/**
 * Smoke test: spawn the MCP server as a subprocess (matching how Claude
 * Desktop and Cursor invoke it) and exercise both tools over stdio.
 *
 * Run with: npm test
 * Or:       npx tsx test/smoke.ts
 */

import { spawn, type ChildProcess } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SERVER_ENTRY = path.resolve(__dirname, '..', 'src', 'index.ts')

interface JsonRpcRequest {
  jsonrpc: '2.0'
  id: number
  method: string
  params?: unknown
}

interface JsonRpcResponse {
  jsonrpc: '2.0'
  id: number
  result?: unknown
  error?: { code: number; message: string }
}

class McpStdioClient {
  private proc: ChildProcess
  private nextId = 1
  private pending = new Map<number, (res: JsonRpcResponse) => void>()
  private buffer = ''

  constructor() {
    this.proc = spawn('npx', ['tsx', SERVER_ENTRY], {
      stdio: ['pipe', 'pipe', 'inherit'],
    })
    this.proc.stdout!.setEncoding('utf8')
    this.proc.stdout!.on('data', (chunk: string) => this.onChunk(chunk))
  }

  private onChunk(chunk: string) {
    this.buffer += chunk
    while (true) {
      const newline = this.buffer.indexOf('\n')
      if (newline < 0) break
      const line = this.buffer.slice(0, newline).trim()
      this.buffer = this.buffer.slice(newline + 1)
      if (!line) continue
      try {
        const msg = JSON.parse(line) as JsonRpcResponse
        if (typeof msg.id === 'number' && this.pending.has(msg.id)) {
          const resolver = this.pending.get(msg.id)!
          this.pending.delete(msg.id)
          resolver(msg)
        }
      } catch {
        // Non-JSON line — ignore
      }
    }
  }

  call(method: string, params?: unknown): Promise<JsonRpcResponse> {
    const id = this.nextId++
    const req: JsonRpcRequest = { jsonrpc: '2.0', id, method, params }
    return new Promise((resolve) => {
      this.pending.set(id, resolve)
      this.proc.stdin!.write(JSON.stringify(req) + '\n')
    })
  }

  close() {
    this.proc.kill('SIGTERM')
  }
}

async function main() {
  const client = new McpStdioClient()
  // Give the server a moment to start.
  await new Promise((r) => setTimeout(r, 1500))

  console.log('1. initialize')
  const init = await client.call('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'smoke-test', version: '0.0.1' },
  })
  if (init.error) throw new Error(`initialize failed: ${init.error.message}`)
  const info = init.result as { instructions?: string; serverInfo: { title?: string } }
  if (!info.instructions?.includes('https://legal.ge/api/mcp/account') ||
      info.serverInfo.title !== 'Legal.ge specialist directory') {
    throw new Error('directory client must identify itself and point to hosted research')
  }
  console.log('   ok\n')

  console.log('2. tools/list')
  const list = await client.call('tools/list')
  if (list.error) throw new Error(`list failed: ${list.error.message}`)
  const tools = (list.result as { tools: { name: string }[] }).tools
  console.log(`   ${tools.length} tools:`, tools.map((t) => t.name).join(', '))
  if (tools.length !== 2) throw new Error('expected 2 tools')
  console.log('   ok\n')

  console.log('3. find_legal_specialists("eviction help", en)')
  const find = await client.call('tools/call', {
    name: 'find_legal_specialists',
    arguments: { query: 'I am being evicted from my apartment', locale: 'en', limit: 3 },
  })
  if (find.error) throw new Error(`find failed: ${find.error.message}`)
  const findRes = find.result as { content: { type: string; text: string }[] }
  const findData = JSON.parse(findRes.content[0].text) as {
    matched_categories: unknown[]
    specialists: unknown[]
    ranking_note?: string
    meta: { took_ms: number }
  }
  console.log(`   matched ${findData.matched_categories.length} categor${findData.matched_categories.length === 1 ? 'y' : 'ies'}`)
  console.log(`   ${findData.specialists.length} specialists returned`)
  console.log(`   ranking_note present: ${!!findData.ranking_note}`)
  console.log(`   took ${findData.meta.took_ms}ms`)
  console.log('   ok\n')

  console.log('4. classify_legal_intent("ipoteka kontrakti", ka)')
  const classify = await client.call('tools/call', {
    name: 'classify_legal_intent',
    arguments: { query: 'ipoteka kontrakti', locale: 'ka' },
  })
  if (classify.error) throw new Error(`classify failed: ${classify.error.message}`)
  const classifyData = JSON.parse(
    (classify.result as { content: { text: string }[] }).content[0].text,
  ) as { matched_categories: unknown[] }
  console.log(`   matched ${classifyData.matched_categories.length} categories`)
  console.log('   ok\n')

  console.log('5. error path — missing query')
  const bad = await client.call('tools/call', {
    name: 'find_legal_specialists',
    arguments: { locale: 'en' },
  })
  if (!bad.error) throw new Error('expected error for missing query, got result')
  console.log(`   error caught: ${bad.error.message}`)
  console.log('   ok\n')

  console.log('All smoke tests passed.')
  client.close()
  // Give the subprocess a tick to exit cleanly.
  await new Promise((r) => setTimeout(r, 200))
  process.exit(0)
}

main().catch((e) => {
  console.error('FAIL:', e)
  process.exit(1)
})
