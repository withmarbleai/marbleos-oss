import assert from 'node:assert/strict'
import test from 'node:test'
import { startMarbleApiGateway } from '../../electron/marble-api-gateway.mjs'
import {
  getGraphicImageEditProxyUrl, getGraphicImageProxyUrl, getMarbleApifyRunUrl,
  MARBLE_LOCAL_GATEWAY_BASE_URL_ENV_VAR,
} from '../../electron/marble-api-config.mjs'

async function createBridge(t, handler) {
  const gateway = await startMarbleApiGateway({
    handleToolRequest: handler,
    handleComposioMcp: (req, res) => res.end(req.method),
  })
  t.after(() => gateway.close())
  return { [MARBLE_LOCAL_GATEWAY_BASE_URL_ENV_VAR]: gateway.baseUrl }
}

test('only authenticated local tool paths reach the requested provider', async t => {
  const calls = []
  const env = await createBridge(t, (path, body, signal, contentType) => {
    calls.push({ path, body, contentType, aborted: signal.aborted })
    return { runId: 'example' }
  })
  const url = getMarbleApifyRunUrl(env)
  for (const denied of [new URL('/apify/run', url), url + '/unknown', url + '?key=x']) {
    assert.equal((await fetch(denied, { method: 'POST' })).status, 404)
  }
  assert.equal((await fetch(url, { method: 'POST', headers: { origin: 'https://example.com' } })).status, 404)
  assert.equal((await fetch(url)).status, 404)
  const body = Buffer.from([0, 255, 15])
  const contentType = 'multipart/form-data; boundary=test'
  const result = await fetch(getGraphicImageEditProxyUrl(env), {
    method: 'POST', headers: { 'content-type': contentType }, body,
  })
  assert.deepEqual(await result.json(), { runId: 'example' })
  assert.deepEqual(calls, [{ path: '/v1/images/edits', body, contentType, aborted: false }])
  const mcp = await fetch(env[MARBLE_LOCAL_GATEWAY_BASE_URL_ENV_VAR] + '/composio/mcp', { method: 'DELETE' })
  assert.equal(await mcp.text(), 'DELETE')
})

test('provider HTTP status and error message reach the MCP client', async t => {
  const env = await createBridge(t, () => {
    throw Object.assign(new Error('Limit reached'), { statusCode: 429, retryAfter: '30' })
  })
  const result = await fetch(getGraphicImageProxyUrl(env), { method: 'POST' })
  assert.equal(result.status, 429)
  assert.equal(result.headers.get('retry-after'), '30')
  assert.deepEqual(await result.json(), { error: { message: 'Limit reached' } })
})

test('a missing or remote gateway never sends data to a hosted service', () => {
  for (const base of [undefined, 'https://example.com', 'http://127.0.0.1:1']) {
    assert.throws(() => getMarbleApifyRunUrl({ [MARBLE_LOCAL_GATEWAY_BASE_URL_ENV_VAR]: base }))
  }
})
