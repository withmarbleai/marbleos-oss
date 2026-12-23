import assert from 'node:assert/strict'
import test from 'node:test'

import { AVAILABLE_CURATED_APIFY_APP_IDS } from '../../electron/curated-apify-apps.mjs'
import {
  buildCuratedApifyMcpToolResult,
  getCuratedApifyRuntimeApp,
  runCuratedApifyApp,
} from '../../electron/apify-curated-app-mcp.mjs'

process.env.MARBLEOS_LOCAL_API_GATEWAY_BASE_URL = 'http://127.0.0.1:1234/' + 'a'.repeat(64)

test('every curated tool exposes the same optional raw-results boolean', () => {
  for (const appId of AVAILABLE_CURATED_APIFY_APP_IDS) {
    const schema = getCuratedApifyRuntimeApp(appId).inputSchema.includeRawResults
    assert.equal(schema.parse(undefined), undefined, appId)
    assert.equal(schema.parse(true), true, appId)
    assert.equal(schema.parse(false), false, appId)
    assert.equal(schema.safeParse('true').success, false, appId)
  }
})

test('curated scraper text fields retain complete provider text and line breaks', () => {
  const fullText = `  Opening paragraph.\n\n${'Detailed source content. '.repeat(1200)}\nFinal sentence with important evidence.  `
  const cases = [
    ['google-maps-scraper', { description: fullText }, {}, ['description']],
    ['website-content-crawler', { text: fullText, markdown: fullText }, {}, ['textPreview', 'markdownPreview']],
    ['google-search-results', { organicResults: [{ description: fullText }] }, { maxItems: 1 }, ['description']],
    ['tiktok-scraper', { text: fullText }, {}, ['description']],
    ['instagram-scraper', { caption: fullText, text: fullText, biography: fullText }, { operation: 'run' }, ['caption', 'text', 'biography']],
    ['pinterest', { description: fullText }, {}, ['description']],
    ['linkedin', { text: fullText, description: fullText }, { operation: 'post_search' }, ['text', 'description']],
    ['reddit', { title: fullText, body: fullText, selfText: fullText }, { operation: 'post_details' }, ['title', 'body', 'selfText']],
  ]
  for (const [appId, item, input, fields] of cases) {
    const app = getCuratedApifyRuntimeApp(appId)
    const results = app.normalizeResults([item], input)
    const response = buildCuratedApifyMcpToolResult({ appId, results, rawResults: [item], summary: 'Results' })
    for (const field of fields) {
      assert.equal(response.structuredContent.results[0][field], fullText, `${appId}: ${field}`)
    }
    assert.ok(response.content[0].text.includes(JSON.stringify(fullText)), appId)
    assert.equal(Object.hasOwn(response.structuredContent, 'rawResults'), false)
  }
})

test('Instagram omits raw records by default while retaining media URLs', async (t) => {
  const originalFetch = globalThis.fetch
  t.after(() => { globalThis.fetch = originalFetch })
  const rawPost = {
    id: 'post-1',
    url: 'https://www.instagram.com/p/example/',
    caption: 'A useful tutorial',
    displayUrl: 'https://example.com/thumbnail.jpg',
    videoUrl: 'https://example.com/video.mp4',
    audioUrl: 'https://example.com/audio.m4a',
    latestComments: [{ text: 'provider-only-comment'.repeat(10000) }],
  }
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init.body)
    assert.equal(Object.hasOwn(body.actorInput, 'includeRawResults'), false)
    return new Response(JSON.stringify({ operation: 'run', results: [rawPost] }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    })
  }
  for (const includeRawResults of [undefined, false, true]) {
    const result = await runCuratedApifyApp('instagram-scraper', {
      directUrls: [rawPost.url], resultsType: 'posts', maxItems: 1,
      ...(includeRawResults === undefined ? {} : { includeRawResults }),
    })
    // Internal consumers, including website imports, still have raw data.
    assert.deepEqual(result.rawResults, [rawPost])
    const toolResult = buildCuratedApifyMcpToolResult(result)
    const data = toolResult.structuredContent
    assert.equal(data.rawResultCount, 1)
    for (const key of ['displayUrl', 'videoUrl', 'audioUrl']) {
      assert.equal(data.results[0][key], rawPost[key])
    }
    if (includeRawResults === true) {
      assert.deepEqual(data.rawResults, [rawPost])
    } else {
      assert.equal(Object.hasOwn(data, 'rawResults'), false)
      assert.equal(JSON.stringify(toolResult).includes('provider-only-comment'), false)
      assert.ok(JSON.stringify(toolResult).length < 10000)
    }
  }
  await assert.rejects(runCuratedApifyApp('instagram-scraper', {
    directUrls: [rawPost.url], includeRawResults: 'true',
  }), /boolean/)
})

test('Instagram topic search keeps normalized Reel media without provider-only fields', async (t) => {
  const originalFetch = globalThis.fetch
  t.after(() => { globalThis.fetch = originalFetch })
  const rawReel = {
    id: 'reel-1',
    url: 'https://www.instagram.com/reel/example/',
    caption: 'A coffee tutorial',
    timestamp: '2026-09-10T12:00:00.000Z',
    ownerUsername: 'coffee_creator',
    likesCount: 400,
    commentsCount: 12,
    displayUrl: 'https://example.com/cover.jpg',
    videoUrl: 'https://example.com/reel.mp4',
    providerOnlyPayload: 'private-provider-field'.repeat(1000),
  }
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init.body)
    assert.equal(body.operation, 'search_posts')
    assert.deepEqual(Object.keys(body.actorInput).sort(), ['search', 'searchLimit', 'searchType'])
    return new Response(JSON.stringify({
      operation: 'search_posts',
      actorId: 'apify/instagram-search-scraper',
      results: [rawReel],
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const result = await runCuratedApifyApp('instagram-scraper', {
    operation: 'search_posts',
    search: 'coffee tutorials',
    maxItems: 1,
  })
  const toolResult = buildCuratedApifyMcpToolResult(result)
  const data = toolResult.structuredContent

  assert.equal(data.results[0].resultType, 'reels')
  for (const key of [
    'url',
    'caption',
    'timestamp',
    'ownerUsername',
    'likesCount',
    'commentsCount',
    'displayUrl',
    'videoUrl',
  ]) {
    assert.equal(data.results[0][key], rawReel[key])
  }
  assert.equal(data.rawResultCount, 1)
  assert.equal(Object.hasOwn(data, 'rawResults'), false)
  assert.equal(JSON.stringify(toolResult).includes('private-provider-field'), false)
})
