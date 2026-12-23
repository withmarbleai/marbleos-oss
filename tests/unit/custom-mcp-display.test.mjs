import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import test from 'node:test'

import {
  cacheCustomMcpFavicon,
  getBrandDomainFromUrl,
  normalizeCustomMcpDisplayMetadataMap,
  resolveCustomMcpDisplayMetadata,
} from '../../electron/custom-mcp-display.mjs'
import { getMcpServerDisplayIconUrl } from '../../shared/mcp-icons.js'

const server = {
  name: 'example-mcp',
  transport: { type: 'streamable_http', url: 'https://mcp.example.com/mcp?token=private' },
}

function iconResponse(bytes) {
  return Object.assign(Readable.from([bytes]), { statusCode: 200, headers: {} })
}

test('resolves the product domain from a remote MCP endpoint', () => {
  assert.equal(getBrandDomainFromUrl('https://mcp.apify.com/'), 'apify.com')
  assert.equal(getBrandDomainFromUrl('https://github.com/apify'), null)
})

test('live server and tool icons both avoid a website lookup', async () => {
  const metadata = resolveCustomMcpDisplayMetadata(server)
  const icons = [{ src: 'https://example.com/server.png' }]
  let requests = 0
  for (const status of [{ serverInfo: { icons } }, { tools: { search: { icons } } }]) {
    assert.equal(await cacheCustomMcpFavicon(status, metadata, {
      request: async () => { requests++ },
    }), false)
    assert.equal(getMcpServerDisplayIconUrl(status), icons[0].src)
  }
  assert.equal(requests, 0)
})

test('uses the public site favicon once and stores the image bytes in settings', async () => {
  const metadata = resolveCustomMcpDisplayMetadata(server)
  const requested = []
  const { createCanvas } = await import('@napi-rs/canvas')
  const bytes = createCanvas(16, 16).toBuffer('image/png')
  const request = async (url) => {
    requested.push(url.href)
    return iconResponse(bytes)
  }
  assert.equal(await cacheCustomMcpFavicon(server, metadata, { request }), true)
  assert.equal(metadata.iconSource, 'favicon')
  assert.equal(metadata.iconUrl, `data:image/png;base64,${bytes.toString('base64')}`)
  const saved = JSON.parse(JSON.stringify({ example: metadata }))
  const restored = normalizeCustomMcpDisplayMetadataMap(saved).example
  assert.deepEqual(restored, metadata)
  assert.equal(await cacheCustomMcpFavicon(server, restored, { request }), false)
  assert.deepEqual(requested, ['https://example.com/favicon.ico'])
  assert.equal(getMcpServerDisplayIconUrl({
    displayMetadata: restored,
    serverInfo: { icons: [{ src: 'https://example.com/icon.png' }] },
  }), 'https://example.com/icon.png')
})

test('a PNG header alone is not enough to cache an icon', async () => {
  const metadata = resolveCustomMcpDisplayMetadata(server)
  const request = async () => iconResponse(Buffer.from('89504e470d0a1a0a', 'hex'))
  assert.equal(await cacheCustomMcpFavicon(server, metadata, { request }), false)
  assert.equal(metadata.iconUrl, null)
  assert.equal(metadata.iconSource, null)
})

test('non-images stay empty and do not cause repeated network requests', async () => {
  const metadata = resolveCustomMcpDisplayMetadata(server)
  let requests = 0
  const request = async () => {
    requests++
    return iconResponse(Buffer.from('<html>Missing</html>'))
  }
  assert.equal(await cacheCustomMcpFavicon(server, metadata, { request }), false)
  assert.equal(await cacheCustomMcpFavicon(server, metadata, { request }), false)
  assert.equal(requests, 1)
  assert.equal(metadata.iconUrl, null)
  assert.equal(metadata.iconSource, null)
})

test('local commands without a brand are never sent to a registry or icon service', async () => {
  const local = {
    name: 'local-mcp',
    transport: { type: 'stdio', command: 'npx', args: ['@private/package'] },
  }
  const metadata = resolveCustomMcpDisplayMetadata(local)
  let requests = 0
  await cacheCustomMcpFavicon(local, metadata, { request: async () => { requests++ } })
  assert.equal(requests, 0)
  assert.equal(metadata.iconUrl, null)
})

test('restoring display metadata never reuses external URLs or generated SVGs', () => {
  const map = normalizeCustomMcpDisplayMetadataMap({
    first: { displayName: 'First', iconSource: 'favicon', iconUrl: 'https://example.com/a.png' },
    second: { displayName: 'Second', iconSource: 'favicon', iconUrl: 'data:image/svg+xml;base64,AA==' },
  })
  assert.equal(map.first.iconUrl, null)
  assert.equal(map.second.iconUrl, null)
})
