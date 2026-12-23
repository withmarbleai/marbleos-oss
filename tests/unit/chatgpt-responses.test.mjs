import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  CHATGPT_APP_NAME,
  OPENAI_RESOURCE,
  endChatGptInferenceSession,
  getChatGptAccessToken,
  getChatGptInferenceSession,
  signOutChatGpt,
} from '../../electron/chatgpt-plan.mjs'
import { getChatGptResponsesProxy } from '../../electron/chatgpt-responses.mjs'
import { initializeProviderCredentials, updateChatGptCredentials } from '../../electron/provider-credentials.mjs'

const payload = JSON.stringify({ model: 'fixture', stream: true, store: false, input: [] })

async function setup(t, reply) {
  const userDataPath = await mkdtemp(path.join(os.tmpdir(), 'marble-responses-'))
  t.after(async () => {
    endChatGptInferenceSession()
    await rm(userDataPath, { recursive: true, force: true })
  })
  await initializeProviderCredentials({
    userDataPath,
    safeStorage: {
      isEncryptionAvailable: () => true,
      encryptString: value => Buffer.from(Buffer.from(value).toString('base64')),
    },
  })
  await updateChatGptCredentials(data => {
    data.activeId = t.name
    data.accounts.push({
      clientId: data.activeId,
      tokens: {
        scopes: ['chatgpt.tokens.use.direct'], accessToken: 'original', refreshToken: 'refresh',
        expiresAt: Date.now() + 3600000,
      },
    })
  })
  const requests = []
  const localFetch = globalThis.fetch
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === 'https://auth.openai.com/api/accounts/oauth/revoke') return new Response('')
    if (url === 'https://auth.openai.com/api/accounts/oauth/token') {
      assert.equal(options.body.get('refresh_token'), 'refresh')
      return Response.json({
        access_token: 'renewed', refresh_token: 'rotated', expires_in: 3600, token_type: 'Bearer',
      })
    }
    assert.equal(url, OPENAI_RESOURCE + '/responses')
    const body = await new Response(options.body).text()
    requests.push({ body, headers: options.headers })
    return reply(options.signal)
  })
  const session = getChatGptInferenceSession()
  const proxy = await getChatGptResponsesProxy(session)
  const send = capability => localFetch(proxy.baseUrl + '/responses', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + capability, 'content-type': 'application/json' },
    body: payload,
  })
  return { proxy, session, requests, send }
}

test('two Codex transports renew a shared session without changing the child credentials', async t => {
  const { proxy, session, send, requests } = await setup(t, () =>
    new Response('data: {"type":"response.completed"}\n\n', {
      headers: { 'content-type': 'text/event-stream', 'x-request-id': 'request-id' },
    }))
  const appServer = proxy.authorizeChild()
  const exec = proxy.authorizeChild()
  assert.notEqual(appServer.capability, exec.capability)
  assert.equal((await send('unknown')).status, 401)
  assert.equal(requests.length, 0)
  const first = await send(appServer.capability)
  assert.equal(first.headers.get('x-request-id'), 'request-id')
  assert.match(await first.text(), /response.completed/)
  assert.equal(requests[0].headers.get('authorization'), 'Bearer original')
  assert.equal(requests[0].headers.get('originator'), CHATGPT_APP_NAME)
  assert.equal(requests[0].body, payload)
  await updateChatGptCredentials(data => { data.accounts[0].tokens.expiresAt = 0 })
  await Promise.all([exec, appServer].map(async child => (await send(child.capability)).text()))
  assert.deepEqual(requests.slice(1).map(item => item.headers.get('authorization')),
    ['Bearer renewed', 'Bearer renewed'])
  assert.equal(await getChatGptResponsesProxy(session), proxy)
  exec.revoke()
  assert.equal((await send(exec.capability)).status, 401)
  assert.equal((await send(appServer.capability)).status, 200)
  await signOutChatGpt(async () => {})
  assert.equal(session.aborted, true)
  assert.throws(() => proxy.authorizeChild(), /account changed/)
})

test('SSE reaches the child before completion and plan limits also stop helper requests', async t => {
  let stream
  const encoder = new TextEncoder()
  const { proxy, send, requests } = await setup(t, () =>
    new Response(new ReadableStream({
      start(controller) {
        stream = controller
        controller.enqueue(encoder.encode('data: {"type":"response.created"}\n\n'))
      },
    }), { headers: { 'content-type': 'text/event-stream' } }))
  const { capability } = proxy.authorizeChild()
  const reader = (await send(capability)).body.getReader()
  assert.match(new TextDecoder().decode((await reader.read()).value), /response.created/)
  stream.enqueue(encoder.encode('data: {"type":"response.failed","response":{"error":{"code":"subscription_'))
  stream.enqueue(encoder.encode('sharing_usage_limit_exceeded"}}}\n\n'))
  stream.close()
  while (!(await reader.read()).done) { /* drain SSE */ }
  await assert.rejects(getChatGptAccessToken(), /usage limit/)
  assert.equal((await send(capability)).status, 429)
  assert.equal(requests.length, 1)
})

test('account changes cancel ongoing streams and prevent reuse of a previous capability', async t => {
  let upstream
  const { session, proxy, send, requests } = await setup(t, signal => {
    upstream = signal
    return new Response(new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode('data: {}\n\n')) },
    }), { headers: { 'content-type': 'text/event-stream' } })
  })
  const { capability } = proxy.authorizeChild()
  const reader = (await send(capability)).body.getReader()
  await reader.read()
  await updateChatGptCredentials(data => {
    data.activeId = 'another-client'
    data.accounts.push({ ...data.accounts[0], clientId: data.activeId })
  })
  const replacement = await getChatGptResponsesProxy(getChatGptInferenceSession())
  assert.equal(session.aborted, true)
  assert.equal(upstream.aborted, true)
  assert.throws(() => proxy.authorizeChild(), /account changed/)
  assert.notEqual(proxy, replacement)
  assert.equal(requests.length, 1)
})
