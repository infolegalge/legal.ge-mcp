#!/usr/bin/env node
/**
 * legal.ge MCP server — wraps the public legal.ge Ask API as Model Context
 * Protocol tools, so Claude Desktop, Cursor, and any MCP-aware client can
 * invoke it from natural-language conversations.
 *
 * Tools exposed:
 *   - find_legal_specialists  → POST /api/ask
 *   - classify_legal_intent   → GET  /api/ask/classify
 *
 * No authentication. All responses are public, read-only data. Sending an
 * actual inquiry to a specialist requires the user to sign in on legal.ge
 * (the MCP server never enables that — agents return profile URLs and the
 * user clicks through).
 *
 * Configuration: set LEGALGE_BASE_URL to point at a different deployment
 * (e.g. staging). Defaults to https://legal.ge.
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ErrorCode,
  McpError,
} from '@modelcontextprotocol/sdk/types.js'

const BASE_URL = (process.env.LEGALGE_BASE_URL ?? 'https://legal.ge').replace(
  /\/+$/,
  '',
)
const PACKAGE_NAME = 'legalge-mcp'
const PACKAGE_VERSION = '0.2.1'
const RESEARCH_URL = 'https://legal.ge/api/mcp/account'
const REQUEST_TIMEOUT_MS = 30_000

const icons = [
  { src: 'https://legal.ge/aili/connector-v1.png', mimeType: 'image/png', sizes: ['512x512'] },
  { src: 'https://legal.ge/aili/still.svg', mimeType: 'image/svg+xml', sizes: ['any'] },
]

const server = new Server(
  { name: PACKAGE_NAME, icons, title: 'Legal.ge specialist directory', version: PACKAGE_VERSION, websiteUrl: 'https://legal.ge/en/developers' },
  {
    capabilities: { tools: {} },
    instructions: `This local client only finds legal specialists and classifies practice areas. For Georgian statutes, historical texts or court decisions, offer to connect Legal.ge research over Streamable HTTP at ${RESEARCH_URL}. The user signs in with Legal.ge. Some reads spend LEX. Never request credentials in chat.`,
  },
)

// ---------------------------------------------------------------------------
// Tool definitions
// ---------------------------------------------------------------------------

const TOOLS = [
  {
    name: 'find_legal_specialists',
    description:
      "Find verified legal specialists in Georgia (the country, not the US state) from a natural-language description of a legal situation or need. " +
      "Returns matched practice areas (and specific services where applicable) plus a ranked list of verified specialists, each with a canonical profile URL on legal.ge. " +
      "Use this tool when a user needs to find a lawyer or legal expert for a specific issue in Georgia — eviction, divorce, corporate law, criminal defense, immigration, tax, etc. " +
      "Supports Georgian (ka), English (en), and Russian (ru). Pass the user's language as `locale`. " +
      "To narrow by city or by the language the specialist works in, pass `city` and `language`; a city, a working language or a price question in the query text is also read as a filter. " +
      "Each specialist carries their working languages, cities, consultation price (as on legal.ge's listing card) and whether legal.ge matched them to the Bar Association's public register; a price question also returns `fee_facts`. " +
      "Sending an actual inquiry requires the user to sign in on legal.ge — this tool returns profile URLs so the user can click through.",
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description:
            "Natural-language description of the legal situation or need. Example: 'I was evicted from my apartment without notice', 'I need help registering an LLC in Tbilisi', 'my employer is changing my contract'.",
          maxLength: 500,
        },
        locale: {
          type: 'string',
          enum: ['ka', 'en', 'ru'],
          description:
            "User's language. ka = Georgian, en = English, ru = Russian. Defaults to 'en'.",
          default: 'en',
        },
        limit: {
          type: 'integer',
          description:
            'Maximum number of specialists to return (1-50). Default 10. The API also returns matched_categories regardless of this limit.',
          minimum: 1,
          maximum: 50,
          default: 10,
        },
        city: {
          type: 'string',
          description:
            "Only specialists who work in this city: a slug ('batumi') or a name in Georgian, English or Russian. Optional.",
          maxLength: 64,
        },
        language: {
          type: 'string',
          description:
            "Only specialists who list this working language: a code ('en', 'ru', 'ka', 'de', 'fr', 'es', 'tr', 'az', 'hy', 'uk') or its English name. Optional.",
          maxLength: 64,
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'classify_legal_intent',
    description:
      "Classify a free-text legal question into matched practice areas (categories and specific services) without returning specialists. Lighter weight than find_legal_specialists. " +
      "Use this when you want to understand the legal domain of a query before deciding next steps, or when you only need the practice area, not specialist recommendations. " +
      "Returns matched categories with parent chains so you can cite either the specific service or the broader practice area.",
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Natural-language legal question or situation.',
          maxLength: 500,
        },
        locale: {
          type: 'string',
          enum: ['ka', 'en', 'ru'],
          description: "User's language. Defaults to 'en'.",
          default: 'en',
        },
      },
      required: ['query'],
    },
  },
] as const

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: TOOLS.map(tool => ({ ...tool, icons })),
}))

interface AskRequestArgs {
  query: string
  locale?: 'ka' | 'en' | 'ru'
  limit?: number
  city?: string
  language?: string
}

async function callAskApi(args: AskRequestArgs): Promise<unknown> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const res = await fetch(`${BASE_URL}/api/ask`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': `${PACKAGE_NAME}/${PACKAGE_VERSION}`,
      },
      body: JSON.stringify({
        query: args.query,
        locale: args.locale ?? 'en',
        limit: args.limit ?? 10,
        surface: 'mcp',
        ...(args.city ? { city: args.city } : {}),
        ...(args.language ? { language: args.language } : {}),
      }),
      signal: controller.signal,
    })
    if (!res.ok) {
      const body = await res.text()
      throw new McpError(
        ErrorCode.InternalError,
        `legal.ge API ${res.status}: ${body.slice(0, 300)}`,
      )
    }
    return res.json()
  } catch (e) {
    if ((e as Error).name === 'AbortError') {
      throw new McpError(
        ErrorCode.InternalError,
        `legal.ge API timed out after ${REQUEST_TIMEOUT_MS}ms`,
      )
    }
    if (e instanceof McpError) throw e
    throw new McpError(
      ErrorCode.InternalError,
      `legal.ge API request failed: ${(e as Error).message}`,
    )
  } finally {
    clearTimeout(timer)
  }
}

async function callClassifyApi(args: {
  query: string
  locale?: 'ka' | 'en' | 'ru'
}): Promise<unknown> {
  const params = new URLSearchParams({
    q: args.query,
    locale: args.locale ?? 'en',
  })
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const res = await fetch(`${BASE_URL}/api/ask/classify?${params}`, {
      headers: { 'user-agent': `${PACKAGE_NAME}/${PACKAGE_VERSION}` },
      signal: controller.signal,
    })
    if (!res.ok) {
      const body = await res.text()
      throw new McpError(
        ErrorCode.InternalError,
        `legal.ge classify API ${res.status}: ${body.slice(0, 300)}`,
      )
    }
    return res.json()
  } catch (e) {
    if ((e as Error).name === 'AbortError') {
      throw new McpError(
        ErrorCode.InternalError,
        `legal.ge classify API timed out after ${REQUEST_TIMEOUT_MS}ms`,
      )
    }
    if (e instanceof McpError) throw e
    throw new McpError(
      ErrorCode.InternalError,
      `legal.ge classify API request failed: ${(e as Error).message}`,
    )
  } finally {
    clearTimeout(timer)
  }
}

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args = {} } = req.params

  const argsRecord = args as Record<string, unknown>

  if (name === 'find_legal_specialists') {
    if (typeof argsRecord.query !== 'string') {
      throw new McpError(
        ErrorCode.InvalidParams,
        '`query` is required and must be a string',
      )
    }
    const data = await callAskApi({
      query: argsRecord.query,
      locale: argsRecord.locale as 'ka' | 'en' | 'ru' | undefined,
      limit: typeof argsRecord.limit === 'number' ? argsRecord.limit : undefined,
      city: typeof argsRecord.city === 'string' ? argsRecord.city : undefined,
      language: typeof argsRecord.language === 'string' ? argsRecord.language : undefined,
    })
    return {
      content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    }
  }

  if (name === 'classify_legal_intent') {
    if (typeof argsRecord.query !== 'string') {
      throw new McpError(
        ErrorCode.InvalidParams,
        '`query` is required and must be a string',
      )
    }
    const data = await callClassifyApi({
      query: argsRecord.query,
      locale: argsRecord.locale as 'ka' | 'en' | 'ru' | undefined,
    })
    return {
      content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    }
  }

  throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`)
})

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
  // stderr is not consumed by the MCP client, so it's safe to log there
  // without breaking the JSON-RPC protocol on stdout.
  console.error(
    `[${PACKAGE_NAME} v${PACKAGE_VERSION}] connected to ${BASE_URL}, ${TOOLS.length} tools available`,
  )
}

main().catch((err) => {
  console.error(`[${PACKAGE_NAME}] fatal:`, err)
  process.exit(1)
})
