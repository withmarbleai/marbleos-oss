import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeTalkAvailableTools } from '../../shared/talk-tool-capabilities.js'

import {
  buildCuratedApifyMcpToolResult,
  getCuratedApifyMcpToolDescription,
  runCuratedApifyApp,
} from '../../electron/apify-curated-app-mcp.mjs'

process.env.MARBLEOS_LOCAL_API_GATEWAY_BASE_URL = 'http://127.0.0.1:1234/' + 'a'.repeat(64)

function mockProvider(t, items = []) {
  const originalFetch = globalThis.fetch
  const calls = []
  t.after(() => { globalThis.fetch = originalFetch })
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init.body)
    calls.push(body)
    return new Response(JSON.stringify({ operation: body.operation, results: items }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    })
  }
  return calls
}

const run = (input) => runCuratedApifyApp('instagram-scraper', input)
const tags = ['lasvegasluxuryrealestate', 'summerlinrealtor', 'movingtolasvegas']
const reelUrl = 'https://www.instagram.com/reel/example/'

test('discovery searches current hashtags, accounts, and places with the search actor input', async (t) => {
  const calls = mockProvider(t)
  for (const searchType of ['hashtag', 'user', 'place']) {
    await run({ operation: 'discover', search: 'Summerlin luxury homes,moving to Las Vegas', searchType, maxItems: 6 })
    assert.deepEqual(calls.at(-1), {
      appId: 'instagram-scraper', operation: 'discover', maxItems: 6,
      actorInput: { search: 'Summerlin luxury homes,moving to Las Vegas', searchType, searchLimit: 3 },
    })
  }
})

test('exact hashtags request posts or reels with discovery disabled and a total item budget', async (t) => {
  const calls = mockProvider(t)
  for (const resultsType of ['posts', 'reels']) {
    await run({ operation: 'hashtag_posts', hashtags: tags, resultsType, maxItems: 30 })
    assert.deepEqual(calls.at(-1), {
      appId: 'instagram-scraper', operation: 'hashtag_posts', maxItems: 30,
      actorInput: { hashtags: tags, resultsType, keywordSearch: false, resultsLimit: 10 },
    })
  }
  await run({ operation: 'hashtag_posts', hashtags: ['#summerlinrealtor'], maxItems: 1 })
  assert.deepEqual(calls.at(-1).actorInput.hashtags, ['#summerlinrealtor'])
})

test('reel scraping defaults paid extras off and maps profiles and URLs to username', async (t) => {
  const calls = mockProvider(t)
  await run({ operation: 'reels', usernames: ['example'], directUrls: [reelUrl], maxItems: 6 })
  assert.deepEqual(calls[0], {
    appId: 'instagram-scraper', operation: 'reels', maxItems: 6,
    actorInput: {
      username: ['example', reelUrl], resultsLimit: 3,
      skipPinnedPosts: false, skipTrialReels: false,
      includeTranscript: false, includeDownloadedVideo: false, includeSharesCount: false,
    },
  })
  await run({
    operation: 'reels', directUrls: ['https://www.instagram.com/example/'], maxItems: 4,
    onlyPostsNewerThan: '2 days', skipPinnedPosts: true, skipTrialReels: true,
    includeTranscript: true, includeDownloadedVideo: true, includeSharesCount: true,
  })
  assert.deepEqual(calls[1].actorInput, {
    username: ['https://www.instagram.com/example/'], resultsLimit: 4,
    onlyPostsNewerThan: '2 days', skipPinnedPosts: true, skipTrialReels: true,
    includeTranscript: true, includeDownloadedVideo: true, includeSharesCount: true,
  })
})

test('reel enrichment accepts search-returned post URLs without rewriting them', async (t) => {
  const calls = mockProvider(t)
  const url = 'https://www.instagram.com/p/CwD-2BUx4nS/'
  await run({ operation: 'reels', directUrls: [url], includeTranscript: true, maxItems: 1 })
  assert.deepEqual(calls[0].actorInput.username, [url])
  assert.equal(calls[0].actorInput.includeTranscript, true)
  assert.equal(calls[0].maxItems, 1)
})

test('analytics requests one result per tag without feed or discovery options', async (t) => {
  const calls = mockProvider(t)
  await run({ operation: 'hashtag_analytics', hashtags: tags, maxItems: 3 })
  assert.deepEqual(calls[0].actorInput, {
    hashtags: tags, includeLatestPosts: false, includeTopPosts: false,
  })
  await run({ operation: 'hashtag_analytics', hashtags: tags, maxItems: 3, includeLatestPosts: true, includeTopPosts: true })
  assert.deepEqual(calls[1].actorInput, {
    hashtags: tags, includeLatestPosts: true, includeTopPosts: true,
  })
})

test('unsupported combinations fail before starting a paid actor', async (t) => {
  const calls = mockProvider(t)
  const hashtagInput = { operation: 'hashtag_posts', hashtags: tags, maxItems: 3 }
  const reelInput = { operation: 'reels', directUrls: [reelUrl], maxItems: 1 }
  const invalid = [
    { operation: 'discover' },
    { operation: 'discover', search: 'Summerlin', searchType: 'profile' },
    { operation: 'discover', search: 'Summerlin', directUrls: [reelUrl] },
    { operation: 'discover', search: 'Summerlin', onlyPostsNewerThan: '1 day' },
    { operation: 'discover', search: 'Summerlin', resultsType: 'details' },
    { operation: 'discover', search: 'Summerlin', includeTranscript: true },
    { operation: 'hashtag_posts' },
    { ...hashtagInput, hashtags: ['summerlinrealtor,movingtolasvegas'] },
    { ...hashtagInput, hashtags: ['moving to las vegas'] },
    { ...hashtagInput, hashtags: ['https://www.instagram.com/explore/tags/summerlinrealtor/'] },
    { ...hashtagInput, onlyPostsNewerThan: '1 day' },
    { ...hashtagInput, resultsType: 'details' },
    { ...hashtagInput, directUrls: [reelUrl] },
    { ...hashtagInput, search: 'real estate' },
    { ...hashtagInput, maxItems: 2 },
    { ...hashtagInput, includeTranscript: true },
    { ...hashtagInput, includeLatestPosts: true },
    { ...hashtagInput, operation: 'hashtag_analytics', maxItems: 2 },
    { ...hashtagInput, operation: 'hashtag_analytics', onlyPostsNewerThan: '1 day' },
    { ...hashtagInput, operation: 'hashtag_analytics', resultsType: 'reels' },
    { operation: 'reels' },
    { ...reelInput, resultsType: 'comments' },
    { ...reelInput, directUrls: ['https://example.com/reel/example/'] },
    { ...reelInput, directUrls: ['https://www.instagram.com/explore/tags/vegas/'] },
    { ...reelInput, directUrls: ['https://www.instagram.com/stories/example/'] },
    { ...reelInput, includeTopPosts: false },
    { ...reelInput, searchType: 'profile' },
    { ...reelInput, addParentData: true },
    { operation: 'run', directUrls: [reelUrl], includeTranscript: true },
    { operation: 'run', directUrls: [reelUrl], hashtags: tags },
    { operation: 'search_posts', search: 'homes', skipTrialReels: false },
  ]
  for (const input of invalid) {
    await assert.rejects(run(input), undefined, JSON.stringify(input))
  }
  assert.equal(calls.length, 0)
})

test('full captions, comments, bios, and transcripts survive runtime and MCP output', async (t) => {
  const caption = `  First paragraph\n\n${'Context with details. '.repeat(100)}\nMoving to Summerlin next month.  `
  const text = `${'Comment context. '.repeat(70)}\nClosing next Friday.`
  const biography = `${'Bio details. '.repeat(60)}\nBased in Las Vegas.`
  const transcript = `${'Spoken content. '.repeat(500)}\nThe final spoken sentence.`
  const items = [{
    id: 'example', caption, text, biography, transcript,
    downloadedVideo: 'https://example.com/download.mp4',
    videoViewCount: 120, videoPlayCount: 130, videoDuration: 45.2,
    sharesCount: 0, isPinned: false, providerOnly: 'not-normalized',
  }]
  mockProvider(t, items)
  for (const input of [
    { operation: 'run', directUrls: [reelUrl] },
    { operation: 'search_posts', search: 'homes' },
    { operation: 'hashtag_posts', hashtags: tags },
    { operation: 'reels', directUrls: [reelUrl], includeTranscript: true },
  ]) {
    const response = buildCuratedApifyMcpToolResult(await run(input))
    const row = response.structuredContent.results[0]
    for (const key of ['caption', 'text', 'biography', 'transcript', 'downloadedVideo', 'videoViewCount', 'videoPlayCount', 'videoDuration', 'sharesCount', 'isPinned']) {
      assert.equal(row[key], items[0][key], `${input.operation}: ${key}`)
    }
    assert.ok(response.content[0].text.includes(JSON.stringify(caption)))
    assert.ok(response.content[0].text.includes(JSON.stringify(transcript)))
    assert.equal(Object.hasOwn(response.structuredContent, 'rawResults'), false)
    assert.equal(JSON.stringify(response).includes('not-normalized'), false)
  }
})

test('analytics exposes statistics and related tags, with samples using the same full post schema', async (t) => {
  const caption = 'Complete sample caption. '.repeat(40)
  mockProvider(t, [{
    id: 'vegas', name: 'vegas', postsCount: 1234, posts: '1.23 K', postsPerDay: '12',
    related: [{ hash: '#summerlin', info: '2 K', extra: 'omit-me' }],
    frequent: [{ hash: '#lasvegas', info: '3 K' }],
    relatedRare: [{ hash: '#moving', info: '5' }],
    latestPosts: [{ id: 'post-1', caption, videoPlayCount: 14, extra: 'omit-me' }],
    topPosts: [{ id: 'post-2', caption }],
  }])
  const result = await run({ operation: 'hashtag_analytics', hashtags: ['vegas'], includeLatestPosts: true, includeTopPosts: true })
  assert.equal(result.resultSummary, '1 hashtag')
  const row = result.results[0]
  assert.equal(row.resultType, 'hashtags')
  assert.equal(row.postsCount, 1234)
  assert.equal(row.postsPerDay, '12')
  assert.deepEqual(row.related, [{ hash: '#summerlin', info: '2 K' }])
  assert.deepEqual(row.frequent, [{ hash: '#lasvegas', info: '3 K' }])
  assert.deepEqual(row.relatedRare, [{ hash: '#moving', info: '5' }])
  assert.equal(row.latestPosts[0].caption, caption)
  assert.equal(row.latestPosts[0].videoPlayCount, 14)
  assert.equal(row.topPosts[0].caption, caption)
  assert.equal(JSON.stringify(row).includes('omit-me'), false)
})

test('provider errors remain visible instead of becoming blank success records', async (t) => {
  mockProvider(t, [{ error: 'no_items', errorDescription: 'No public results found.' }])
  for (const operation of ['hashtag_posts', 'hashtag_analytics']) {
    const result = await run({ operation, hashtags: ['vegas'] })
    assert.equal(result.results[0].error, 'no_items')
    assert.equal(result.results[0].errorDescription, 'No public results found.')
  }
})

test('tool guidance distinguishes exact tags, topics, reel extras, and analytics', () => {
  const description = getCuratedApifyMcpToolDescription('instagram-scraper')
  const [tool] = normalizeTalkAvailableTools([{ id: 'instagram', name: 'Instagram', description }])
  assert.equal(tool.description, description, 'widget tool inventory must retain the complete routing guidance')
  for (const operation of ['hashtag_posts', 'search_posts', 'reels', 'hashtag_analytics', 'run']) {
    assert.ok(description.includes(`operation ${operation}`))
  }
  assert.match(description, /off by default/)
  assert.match(description, /does not support date filters/)
  assert.match(description, /returned in full/)
  assert.match(description, /start with search-based discovery/)
  assert.match(description, /Do not invent relevant hashtags, accounts, or URLs from memory/)
  assert.match(description, /discover with searchType hashtag, user, or place/)
})
