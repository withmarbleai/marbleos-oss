import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { availableProviderTools, handleToolRequest } from '../../electron/local-tool-providers.mjs'
import {
  initializeProviderCredentials,
  setProviderKey,
} from '../../electron/provider-credentials.mjs'

test.beforeEach(async (t) => {
  const userDataPath = await mkdtemp(path.join(os.tmpdir(), 'local-provider-test-'))
  t.after(() => rm(userDataPath, { recursive: true, force: true }))
  await initializeProviderCredentials({
    safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s) },
    userDataPath,
  })
})

function runActor(t, data, actors = []) {
  return handleToolRequest('/apify/run', Buffer.from(JSON.stringify(data)), t.signal, 'application/json', actors)
}

test('saved tool selections follow key changes without losing other tools', async () => {
  const graphic = { id: '__builtin_svg' }
  const imageTool = { serverName: 'marble_tools', name: 'generate_graphic_with_gpt_image' }
  const reddit = { id: 'curated_app_reddit' }
  const actor = { id: 'apify_actor_example/custom' }
  const runTool = { serverName: 'marble_curated_apps', name: 'run_apify_actor' }
  const custom = { serverName: 'custom', name: 'run_apify_actor' }
  const tools = [graphic, imageTool, reddit, actor, runTool, custom, '__builtin_pdf']
  assert.deepEqual(availableProviderTools(tools), [custom, '__builtin_pdf'])
  await setProviderKey('openai', 'images')
  assert.deepEqual(availableProviderTools(tools), [graphic, imageTool, custom, '__builtin_pdf'])
  await setProviderKey('apify', 'actors')
  assert.deepEqual(availableProviderTools(tools), tools)
  await setProviderKey('openai', '')
  assert.deepEqual(availableProviderTools(tools), [reddit, actor, runTool, custom, '__builtin_pdf'])
  await setProviderKey('apify', '')
  assert.deepEqual(availableProviderTools(tools), [custom, '__builtin_pdf'])
})

test('Apify waits on the original paid run and reads the requested dataset rows', async (t) => {
  const requests = []
  const responses = [
    { data: { id: 'one', status: 'RUNNING' } },
    { data: { id: 'one', status: 'SUCCEEDED', defaultDatasetId: 'items' } },
    [{ id: 'reel' }],
  ]
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push({ url: new URL(url), options })
    return Response.json(responses.shift())
  })
  const data = {
    appId: 'instagram-scraper', operation: 'search_posts',
    actorInput: { search: 'coffee', searchType: 'popular', searchLimit: 2 }, maxItems: 2,
  }
  await assert.rejects(runActor(t, data), /Apify API key/)
  assert.equal(requests.length, 0)
  await setProviderKey('apify', 'test-token')
  const result = await runActor(t, data)
  assert.equal(result.actorId, 'apify/instagram-search-scraper')
  assert.deepEqual(result.results, [{ id: 'reel' }])
  assert.deepEqual(requests.map(({ options }) => options.method), ['POST', 'GET', 'GET'])
  for (const { url, options } of requests) {
    assert.equal(url.origin, 'https://api.apify.com')
    assert.equal(options.headers.Authorization, 'Bearer test-token')
    assert.equal(url.searchParams.has('token'), false)
  }
  assert.equal(requests[0].url.pathname, '/v2/actors/apify~instagram-search-scraper/runs')
  assert.equal(requests[0].url.searchParams.get('maxItems'), '2')
  assert.equal(requests[0].url.searchParams.get('maxTotalChargeUsd'), '1')
  assert.equal(requests[0].url.searchParams.get('forcePermissionLevel'), 'LIMITED_PERMISSIONS')
  assert.deepEqual(JSON.parse(requests[0].options.body), data.actorInput)
  assert.equal(requests[1].url.pathname, '/v2/actor-runs/one')
  assert.equal(requests[2].url.pathname, '/v2/datasets/items/items')
  assert.equal(requests[2].url.searchParams.get('limit'), '2')
})

test('a disconnected Actor cannot run, and failed runs do not return a dataset', async (t) => {
  await setProviderKey('apify', 'test-token')
  const request = t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(new URL(url).pathname, '/v2/actors/example~custom/runs')
    assert.equal(new URL(url).searchParams.get('maxItems'), '1')
    assert.equal(new URL(url).searchParams.get('maxTotalChargeUsd'), '1')
    return Response.json({ data: { id: 'failed', status: 'FAILED' } })
  })
  const data = {
    appId: 'apify-actor', operation: 'run', actorId: 'example/custom',
    actorInput: {}, maxItems: 1,
  }
  await assert.rejects(runActor(t, data), /not connected/)
  await assert.rejects(runActor(t, { ...data, appId: 'linkedin' }), /Unsupported Apify operation/)
  assert.equal(request.mock.callCount(), 0)
  await assert.rejects(runActor(t, data, [{ actorId: data.actorId }]), /FAILED/)
  assert.equal(request.mock.callCount(), 1)
})

test('image rate limits carry the retry interval back to the local gateway', async (t) => {
  await setProviderKey('openai', 'images')
  t.mock.method(globalThis, 'fetch', async () => Response.json(
    { error: { message: 'Rate limited' } },
    { status: 429, headers: { 'retry-after': '12' } },
  ))
  await assert.rejects(
    handleToolRequest('/v1/images/generations', Buffer.from('{}'), t.signal, 'application/json'),
    { statusCode: 429, retryAfter: '12', message: 'Rate limited' },
  )
})

test('image generation and edits preserve request bytes and read the current OpenAI key', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [{ b64_json: 'AQ==' }] }))
  const form = new FormData()
  form.append('image[]', new Blob([Uint8Array.of(0, 255)], { type: 'image/png' }), 'input.png')
  form.append('mask', new Blob([Uint8Array.of(255, 0)], { type: 'image/png' }), 'mask.png')
  const edit = new Response(form)
  const generate = Buffer.from(JSON.stringify({ model: 'gpt-image-2', prompt: 'a leaf' }))
  const execute = (route, body, type) => handleToolRequest(route, body, t.signal, type)
  await assert.rejects(execute('/v1/images/generations', generate, 'application/json'), /OpenAI API key/)
  for (const [route, body, contentType, key] of [
    ['/v1/images/generations', generate, 'application/json', 'first'],
    ['/v1/images/edits', Buffer.from(await edit.arrayBuffer()), edit.headers.get('content-type'), 'second'],
  ]) {
    await setProviderKey('openai', key)
    const result = await execute(route, body, contentType)
    assert.equal(result.data[0].b64_json, 'AQ==')
    const [url, options] = request.mock.calls.at(-1).arguments
    assert.equal(url, 'https://api.openai.com' + route)
    assert.equal(options.headers.Authorization, 'Bearer ' + key)
    assert.equal(options.headers['Content-Type'], contentType)
    assert.deepEqual(options.body, body)
  }
  await assert.rejects(execute('/v1/responses', generate, 'application/json'), /Unknown local tool/)
  assert.equal(request.mock.callCount(), 2)
})
