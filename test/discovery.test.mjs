import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read = name => readFileSync(new URL('../'+name,import.meta.url),'utf8')
const listing = JSON.parse(read('server.json'))
const endpoint = 'https://legal.ge/api/mcp/account'
test('registry selects only the supported research transport',()=>{
  assert.equal(listing.name,'io.github.infolegalge/legal-ge')
  assert.deepEqual(listing.remotes,[{type:'streamable-http',url:endpoint}])
  assert.equal(listing.packages,undefined)
  assert.ok(listing.description.length<=100)
  assert.match(listing.description,/Georgian law/)
})
test('first install target, sample HTTP config and both CLI commands agree',()=>{
  const doc=read('README.md')
  assert.equal(doc.match(/https:\/\/legal\.ge\/api\/mcp[^\s`]*/)[0],endpoint)
  const config=JSON.parse(doc.split('```json\n')[1].split('```')[0])
  assert.deepEqual(config.mcpServers.aili,{type:'http',url:endpoint})
  for(const cmd of ['codex mcp add aili --url ','claude mcp add --transport http aili ','agy mcp add --type http aili '])assert.ok(doc.includes(cmd+endpoint))
  assert.ok(doc.includes('claude mcp login aili'))
  assert.doesNotMatch(doc,/claude mcp add --transport http legal[.-]?ge/i)
  assert.match(doc,/specialist lookup only/)
})
test('npm package and lock identify the two-tool compatibility client',()=>{
  const pkg=JSON.parse(read('package.json')),lock=JSON.parse(read('package-lock.json'))
  assert.ok(pkg.description.includes(endpoint))
  assert.match(pkg.description,/two local tools/)
  assert.equal(pkg.version,lock.packages[''].version)
  assert.equal(pkg.version,lock.version)
  assert.ok(read('src/index.ts').includes("const PACKAGE_VERSION = '"+pkg.version+"'"))
})
test('the hosted listing and local package lead to the multilingual setup guide',()=>{
  const doc=read('README.md')
  assert.equal(listing.websiteUrl,'https://legal.ge/en/mcp')
  assert.equal(JSON.parse(read('package.json')).homepage,listing.websiteUrl)
  for(const locale of ['ka','en','ru'])assert.ok(doc.includes('https://legal.ge/'+locale+'/mcp)'))
  const prompts=doc.split('## Start with a free search')[1].split('Open [Civil Code')[0]
  assert.equal(prompts.match(/search_law/g).length,3)
  assert.equal(prompts.match(/LEX/g).length,3)
  assert.match(doc,/OAuth/)
  assert.match(doc,/around 80 LEX/)
  assert.doesNotMatch(doc,/\?key=|lgk_/)
})
test('the local client and hosted registry advertise the same AILI portrait', async () => {
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js')
  const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js')
  const { fileURLToPath } = await import('node:url')
  const client = new Client({ name: 'discovery-test', version: '1' })
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', fileURLToPath(new URL('../src/index.ts', import.meta.url))],
  })
  try {
    await client.connect(transport)
    assert.equal(listing.icons[0].src, 'https://legal.ge/aili/connector-v1.png')
    assert.deepEqual(client.getServerVersion().icons, listing.icons)
    const { tools } = await client.listTools()
    assert.deepEqual(tools.map(tool => tool.name), ['find_legal_specialists', 'classify_legal_intent'])
    for (const tool of tools) assert.deepEqual(tool.icons, listing.icons)
  } finally {
    await client.close()
  }
})
