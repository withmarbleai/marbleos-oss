import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { PassThrough, Readable } from 'node:stream'
import test from 'node:test'

import { createComposioClient } from '../../electron/composio-client.mjs'
import {
  composioClient,
  configureComposio,
  syncComposioConnections,
} from '../../electron/composio-local.mjs'
import { initializeProviderCredentials } from '../../electron/provider-credentials.mjs'
import { buildCustomWidgetBuilderDynamicTools } from '../../electron/prompts/custom-feed-widget-prompts.mjs'
import { resolveCustomWidgetRecommendationIntegrations } from '../../electron/custom-feed-widget.mjs'

async function profile(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'composio-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return directory
}

const apiKey = 'test-project-key'
const toolkit = {
  slug: 'google_analytics',
  name: 'Google Analytics',
  meta: { description: 'Website traffic analytics', logo: 'https://example.com/google-analytics.png' },
  enabled: true,
  composio_managed_auth_schemes: ['OAUTH2'],
  auth_config_details: [{ mode: 'oauth2' }],
}
const connectLink = 'https://connect.composio.dev/link/test'
const mcpUrl = 'https://app.composio.dev/tool_router/session/trs_test/mcp'

function sessionResponse(userId, url = mcpUrl) {
  return Response.json({
    session_id: 'trs_test',
    config: { user_id: userId, manage_connections: { enabled: false } },
    mcp: { url },
  })
}

test('missing Composio key leaves widgets usable and no connections to poll', async (t) => {
  const userDataPath = await profile(t)
  await initializeProviderCredentials({ safeStorage: {}, userDataPath })
  configureComposio(userDataPath)
  assert.deepEqual(await syncComposioConnections(), {
    configured: false, mcpPath: null, toolkitSlugs: [], connections: [],
  })
  assert.throws(() => composioClient(), /Composio API key/)
  const tools = buildCustomWidgetBuilderDynamicTools(false).map((tool) => tool.name)
  assert.ok(tools.includes('run_active_widget_preview'))
  assert.ok(!tools.includes('offer_widget_connection'))
  assert.deepEqual(await readdir(userDataPath), [])
})

test('widget recommendations read only the integration fields needed for setup', async (t) => {
  const client = createComposioClient({
    userDataPath: await profile(t),
    apiKey,
    fetchImpl: async () => Response.json({ ...toolkit, internal: 'ignored' }),
  })
  const update = { recommendations: [{ sources: [{ kind: 'composio', toolkitSlug: toolkit.slug }] }] }
  const result = await resolveCustomWidgetRecommendationIntegrations(update, client.readIntegration)
  assert.deepEqual(result.recommendations[0].integrations, [{
    toolkitSlug: toolkit.slug, name: toolkit.name, description: toolkit.meta.description,
    logoUrl: toolkit.meta.logo, auth: { type: 'managed' },
  }])
})

test('Connect opens a provider link and keeps per-key user and credential metadata across restarts', async (t) => {
  const userDataPath = await profile(t)
  const userIds = []
  let configs = 0
  async function fetchImpl(address, options) {
    const url = new URL(address)
    assert.equal(url.origin, 'https://backend.composio.dev')
    const body = options.body && JSON.parse(options.body)
    switch (url.pathname) {
      case '/api/v3.1/toolkits/google_analytics':
        return Response.json({
          ...toolkit, composio_managed_auth_schemes: [], auth_config_details: [{ mode: 'basic_auth' }],
        })
      case '/api/v3.1/auth_configs':
        configs += 1
        assert.equal(body.auth_config.authScheme, 'BASIC')
        assert.deepEqual(body.auth_config.credentials, {})
        return Response.json({
          toolkit: { slug: toolkit.slug },
          auth_config: { id: 'ac_test', auth_scheme: 'BASIC', is_composio_managed: false },
        })
      case '/api/v3.1/tool_router/session':
        assert.deepEqual(body.auth_configs, { google_analytics: 'ac_test' })
        userIds.push(body.user_id)
        return sessionResponse(body.user_id)
      case '/api/v3.1/tool_router/session/trs_test/link':
        assert.deepEqual(body, { toolkit: toolkit.slug })
        return Response.json({ redirect_url: connectLink })
      default: assert.fail(url.href)
    }
  }
  for (const key of [apiKey, apiKey, 'another-project']) {
    const client = createComposioClient({ apiKey: key, userDataPath, fetchImpl })
    assert.equal(await client.connect(toolkit.slug), connectLink)
    client.close()
  }
  assert.equal(configs, 2)
  assert.equal(userIds[0], userIds[1])
  assert.notEqual(userIds[0], userIds[2])
  const directory = path.join(userDataPath, 'composio')
  for (const file of await readdir(directory)) {
    const saved = JSON.parse(await readFile(path.join(directory, file), 'utf8'))
    assert.deepEqual(Object.keys(saved).sort(), ['authConfigs', 'userId'])
    assert.deepEqual(saved.authConfigs, { google_analytics: { id: 'ac_test', scheme: 'BASIC' } })
  }
})

test('disconnect revokes every matching account across pages but never another user', async (t) => {
  let wrongUser = true
  const deleted = []
  const client = createComposioClient({
    apiKey, userDataPath: await profile(t),
    async fetchImpl(address, options) {
      const url = new URL(address)
      if (options.method === 'DELETE') {
        assert.equal(url.searchParams.get('revoke_on_delete'), 'true')
        deleted.push(url.pathname.split('/').at(-1))
        return Response.json({ success: true })
      }
      if (!url.searchParams.has('toolkit_slugs')) return Response.json({ items: [] })
      assert.equal(url.searchParams.get('toolkit_slugs'), 'gmail')
      const second = url.searchParams.get('cursor') === 'next'
      return Response.json({
        items: [{
          user_id: second && wrongUser ? 'another-user' : url.searchParams.get('user_ids'),
          id: second ? 'ca_two' : 'ca_one', toolkit: { slug: 'gmail' },
          status: second ? 'ACTIVE' : 'EXPIRED',
        }],
        next_cursor: second ? null : 'next',
      })
    },
  })
  await assert.rejects(client.disconnect('gmail'), /outside the requested user/)
  assert.deepEqual(deleted, [])
  wrongUser = false
  assert.deepEqual(await client.readConnectionState('gmail'), {
    toolkitSlug: 'gmail', connectionStatus: 'connected',
  })
  const result = await client.disconnect('gmail')
  assert.deepEqual(deleted, ['ca_one', 'ca_two'])
  assert.deepEqual(result.toolkitSlugs, [])
})

test('MCP streams responses only from approved origins with the local project key', async (t) => {
  let allowed = false
  const client = createComposioClient({
    userDataPath: await profile(t), apiKey,
    async fetchImpl(address, options) {
      if (String(address).endsWith('/tool_router/session')) {
        assert.equal(options.headers['x-api-key'], apiKey)
        const { user_id } = JSON.parse(options.body)
        return sessionResponse(user_id, allowed ? mcpUrl : 'https://example.org/mcp')
      }
      assert.equal(String(address), mcpUrl)
      assert.equal(options.redirect, 'error')
      assert.equal(options.headers.get('x-api-key'), apiKey)
      assert.equal(options.headers.get('authorization'), null)
      assert.equal(options.headers.get('mcp-session-id'), 'test-session')
      assert.equal(await new Response(options.body).text(), 'request body')
      return new Response('event data', { headers: { 'content-type': 'text/event-stream', 'set-cookie': 'test' } })
    },
  })
  const req = Object.assign(Readable.from([Buffer.from('request body')]), {
    method: 'POST',
    headers: { authorization: 'Bearer local', 'mcp-session-id': 'test-session', 'x-api-key': 'untrusted' },
  })
  const headers = new Map()
  const res = Object.assign(new PassThrough(), {
    setHeader: (name, value) => headers.set(name, value),
    writeHead: (status) => assert.equal(status, 200),
  })
  await assert.rejects(client.handleMcp(req, res), /unsupported MCP server/)
  allowed = true
  await client.handleMcp(req, res)
  assert.equal(res.read().toString(), 'event data')
  assert.equal(headers.get('content-type'), 'text/event-stream')
  assert.ok(!headers.has('set-cookie'))
})
