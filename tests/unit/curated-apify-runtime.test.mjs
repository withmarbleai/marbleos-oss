import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import test from 'node:test'

import {
  buildCuratedApifyMcpToolResult,
  getCuratedApifyMcpToolDescription,
  runCuratedApifyApp,
} from '../../electron/apify-curated-app-mcp.mjs'

process.env.MARBLEOS_LOCAL_API_GATEWAY_BASE_URL = 'http://127.0.0.1:1234/' + 'a'.repeat(64)
const API_URL = process.env.MARBLEOS_LOCAL_API_GATEWAY_BASE_URL + '/apify/run'
const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x43])
const PNG_BYTES = Buffer.from([
  0x89,
  0x50,
  0x4e,
  0x47,
  0x0d,
  0x0a,
  0x1a,
  0x0a,
])

const CONTROLLED_PIN_IMAGE_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAHklEQVR4nGMQCdjyHxl/3SKHghnooABdAF0DHRQAABlom6G9DBkYAAAAAElFTkSuQmCC',
  'base64',
)
const PINTEREST_VISUAL_ONLY_TRAIT_PATTERN =
  /cobalt checkerboard|mustard yellow triangle/i

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function getMcpImageContent(toolResult) {
  return toolResult.content.filter((entry) => entry.type === 'image')
}

function getMcpTextEvidence(toolResult) {
  const textContent = toolResult.content
    .filter((entry) => entry.type === 'text')
    .map((entry) => entry.text)
    .join('\n')
  return `${textContent}\n${JSON.stringify(toolResult.structuredContent)}`
}

test('curated Apify maxItems controls provider work across every app', async (t) => {
  const originalFetch = globalThis.fetch
  const fetchCalls = []

  globalThis.fetch = async (url, init) => {
    fetchCalls.push(JSON.parse(init?.body ?? '{}'))
    return new Response(JSON.stringify({ operation: 'run', results: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const cases = [
    {
      appId: 'google-maps-scraper',
      input: { searchTerm: 'coffee', maxItems: 50 },
      expectedActorInput: { maxCrawledPlacesPerSearch: 50 },
    },
    {
      appId: 'website-content-crawler',
      input: { startUrl: 'https://example.com/', maxItems: 50 },
      expectedActorInput: { maxCrawlPages: 50, maxResults: 50 },
    },
    {
      appId: 'google-search-results',
      input: { query: 'ai productivity', maxItems: 50 },
      expectedActorInput: { maxPagesPerQuery: 5, resultsPerPage: 10 },
    },
    {
      appId: 'tiktok-scraper',
      input: {
        searchQueries: Array.from({ length: 10 }, (_, index) => `query ${index + 1}`),
        maxItems: 50,
      },
      expectedActorInput: { resultsPerPage: 5 },
    },
    {
      appId: 'instagram-scraper',
      input: {
        directUrls: [
          'https://www.instagram.com/example-one/',
          'https://www.instagram.com/example-two/',
        ],
        maxItems: 50,
      },
      expectedActorInput: { resultsLimit: 25, searchLimit: undefined },
    },
    {
      appId: 'instagram-scraper',
      input: {
        resultsType: 'details',
        searchType: 'profile',
        search: 'coffee',
        maxItems: 20,
      },
      expectedActorInput: { searchLimit: 20 },
    },
    {
      appId: 'instagram-scraper',
      input: {
        resultsType: 'details',
        searchType: 'profile',
        search: 'coffee',
        directUrls: ['https://www.instagram.com/example-one/'],
        maxItems: 50,
      },
      expectedActorInput: { searchLimit: 50 },
    },
    {
      appId: 'instagram-scraper',
      input: {
        resultsType: 'details',
        searchType: 'profile',
        search: 'coffee',
        directUrls: ['https://www.instagram.com/example-one/'],
        maxItems: 1,
      },
      expectedActorInput: { searchLimit: 1 },
    },
    {
      appId: 'instagram-scraper',
      input: {
        operation: 'search_posts',
        search: 'coffee shops, slow travel, bookstores',
        maxItems: 30,
      },
      expectedActorInput: {
        search: 'coffee shops,slow travel,bookstores',
        searchType: 'popular',
        searchLimit: 10,
      },
    },
    ...['posts', 'reels'].map((resultsType) => ({
      appId: 'instagram-scraper',
      input: {
        resultsType,
        searchType: 'profile',
        search: 'coffee',
        directUrls: ['https://www.instagram.com/example-one/'],
        maxItems: 50,
      },
      expectedActorInput: { resultsLimit: 25, searchLimit: 1 },
    })),
    {
      appId: 'pinterest',
      input: {
        queries: ['one', 'two', 'three', 'four', 'five'],
        maxItems: 50,
        ingestImages: false,
      },
      expectedActorInput: { limit: 10 },
    },
    {
      appId: 'linkedin',
      input: {
        operation: 'post_search',
        searchQueries: Array.from({ length: 10 }, (_, index) => `query ${index + 1}`),
        maxItems: 50,
      },
      expectedActorInput: { maxPosts: 5 },
    },
    {
      appId: 'linkedin',
      input: {
        operation: 'company_employees',
        companies: ['one', 'two', 'three', 'four', 'five'],
        companyBatchMode: 'one_by_one',
        maxItems: 50,
      },
      expectedActorInput: { maxItems: 50, maxItemsPerCompany: 10 },
    },
    {
      appId: 'reddit',
      input: {
        operation: 'subreddit_posts',
        targetUrls: [
          'https://www.reddit.com/r/startups/',
          'https://www.reddit.com/r/smallbusiness/',
        ],
        maxItems: 50,
      },
      expectedActorInput: { maxPostsPerSource: 25 },
    },
  ]

  for (const testCase of cases) {
    await runCuratedApifyApp(testCase.appId, testCase.input)
    const requestBody = fetchCalls.at(-1)
    assert.equal(requestBody.maxItems, testCase.input.maxItems)
    for (const [key, value] of Object.entries(testCase.expectedActorInput)) {
      assert.deepEqual(requestBody.actorInput[key], value)
    }
  }

  const fetchCount = fetchCalls.length
  await assert.rejects(
    () =>
      runCuratedApifyApp('google-maps-scraper', {
        searchTerm: 'coffee',
        maxItems: 51,
      }),
    /expected number to be <=50/,
  )
  assert.equal(fetchCalls.length, fetchCount)
})

test('Instagram topic search maps intent to popular Reels and normalizes results', async (t) => {
  const originalFetch = globalThis.fetch
  const fetchCalls = []

  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init?.body ?? '{}')
    fetchCalls.push(body)
    return new Response(JSON.stringify({
      operation: 'search_posts',
      actorId: 'apify/instagram-search-scraper',
      runId: 'instagram-search-run',
      datasetId: 'instagram-search-dataset',
      results: [{
        id: 'reel-1',
        url: 'https://www.instagram.com/reel/example/',
        caption: 'A sustainable travel guide',
        timestamp: '2026-09-10T12:00:00.000Z',
        ownerUsername: 'example_creator',
        ownerFullName: 'Example Creator',
        likesCount: 1200,
        commentsCount: 34,
        displayUrl: 'https://example.com/cover.jpg',
        videoUrl: 'https://example.com/reel.mp4',
      }],
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const result = await runCuratedApifyApp('instagram-scraper', {
    operation: 'search_posts',
    search: 'sustainable travel, train travel',
    maxItems: 12,
  })

  assert.deepEqual(fetchCalls[0], {
    appId: 'instagram-scraper',
    operation: 'search_posts',
    actorInput: {
      search: 'sustainable travel,train travel',
      searchType: 'popular',
      searchLimit: 6,
    },
    maxItems: 12,
  })
  assert.equal(result.operation, 'search_posts')
  assert.equal(result.actorId, 'apify/instagram-search-scraper')
  assert.equal(result.resultSummary, '1 reel, 1 account')
  assert.match(result.summary, /Found 1 Instagram reels result/)
  assert.deepEqual(result.results[0], {
    resultType: 'reels',
    inputUrl: null,
    url: 'https://www.instagram.com/reel/example/',
    id: 'reel-1',
    shortCode: null,
    type: null,
    label: 'example_creator',
    caption: 'A sustainable travel guide',
    text: null,
    biography: null,
    username: null,
    fullName: null,
    ownerUsername: 'example_creator',
    ownerFullName: 'Example Creator',
    ownerId: null,
    likesCount: 1200,
    commentsCount: 34,
    followersCount: null,
    followsCount: null,
    postsCount: null,
    timestamp: '2026-09-10T12:00:00.000Z',
    position: null,
    displayUrl: 'https://example.com/cover.jpg',
    videoUrl: 'https://example.com/reel.mp4',
    audioUrl: null,
    downloadedVideo: null,
    transcript: null,
    videoViewCount: null,
    videoPlayCount: null,
    videoDuration: null,
    sharesCount: null,
    isPinned: null,
    error: null,
    errorDescription: null,
    externalUrl: null,
    verified: null,
    private: null,
    isBusinessAccount: null,
    locationName: null,
    locationId: null,
    addressCityName: null,
    addressCountryCode: null,
    lat: null,
    lng: null,
    dataSource: null,
    hashtags: [],
    mentions: [],
  })
})

test('Instagram topic search rejects unsupported source-specific inputs', async (t) => {
  const originalFetch = globalThis.fetch
  let fetchCount = 0
  globalThis.fetch = async () => {
    fetchCount += 1
    return new Response(JSON.stringify({ results: [] }), { status: 200 })
  }
  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const unsupportedInputs = [
    [{ operation: 'search_posts', maxItems: 5 }, /requires a topic or keyword query/],
    [{ operation: 'search_posts', search: ', ,', maxItems: 5 }, /requires a topic or keyword query/],
    [{ operation: 'search_posts', search: 'travel', directUrls: ['https://www.instagram.com/example/'], maxItems: 5 }, /does not support direct URLs/],
    [{ operation: 'search_posts', search: 'travel', resultsType: 'stories', maxItems: 5 }, /does not support resultsType/],
    [{ operation: 'search_posts', search: 'travel', searchType: 'profile', maxItems: 5 }, /does not support searchType/],
    [{ operation: 'search_posts', search: 'travel', onlyPostsNewerThan: '1 week', maxItems: 5 }, /does not support date filters/],
    [{ operation: 'search_posts', search: 'travel', addParentData: true, maxItems: 5 }, /does not support parent metadata/],
    [{ operation: 'search_posts', search: 'one,two,three', maxItems: 2 }, /must be at least the number of input sources/],
  ]

  for (const [input, errorPattern] of unsupportedInputs) {
    await assert.rejects(runCuratedApifyApp('instagram-scraper', input), errorPattern)
  }
  assert.equal(fetchCount, 0)
})

test('Instagram MCP guidance distinguishes topic search from source scraping', () => {
  const description = getCuratedApifyMcpToolDescription('instagram-scraper')
  assert.match(description, /operation search_posts/)
  assert.match(description, /popular Reels/)
  assert.match(description, /not an exhaustive search/)
  assert.match(description, /not guaranteed to be recent/)
  assert.match(description, /operation run for other source-specific work/)
})

test('Instagram provider errors reject topic search without a found-results summary', async (t) => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => new Response('provider search failed', { status: 502 })
  t.after(() => {
    globalThis.fetch = originalFetch
  })

  await assert.rejects(
    runCuratedApifyApp('instagram-scraper', {
      operation: 'search_posts',
      search: 'sustainable travel',
      maxItems: 5,
    }),
    /Apify request failed \(502\): provider search failed/,
  )
})

test('website crawler calls the local tool bridge without credentials', async (t) => {
  const originalFetch = globalThis.fetch
  const fetchCalls = []

  globalThis.fetch = async (url, init) => {
    fetchCalls.push({
      url,
      method: init?.method,
      headers: init?.headers,
      body: JSON.parse(init?.body ?? '{}'),
    })

    return new Response(
      JSON.stringify({
        operation: 'run',
        actorId: 'apify/website-content-crawler',
        runId: 'run-1',
        datasetId: 'dataset-1',
        results: [
          {
            url: 'https://example.com/',
            metadata: {
              title: 'Example',
              languageCode: 'en',
            },
            text: 'Example website text.',
            markdown: '# Example',
            crawl: {
              loadedUrl: 'https://example.com/',
              loadedTime: '2026-06-04T12:00:00.000Z',
              depth: 0,
              httpStatusCode: 200,
            },
          },
        ],
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    )
  }

  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const result = await runCuratedApifyApp('website-content-crawler', {
    startUrl: 'https://example.com/',
    maxItems: 10,
    maxDepth: 1,
  })

  assert.equal(fetchCalls.length, 1)
  assert.equal(fetchCalls[0].url, API_URL)
  assert.deepEqual(fetchCalls[0].headers, { 'Content-Type': 'application/json' })
  assert.equal(fetchCalls[0].method, 'POST')
  assert.deepEqual(fetchCalls[0].body, {
    appId: 'website-content-crawler',
    operation: 'run',
    actorInput: {
      startUrls: [{ url: 'https://example.com/' }],
      maxCrawlPages: 10,
      maxResults: 10,
      maxCrawlDepth: 1,
      saveMarkdown: true,
      crawlerType: 'playwright:adaptive',
      proxyConfiguration: {
        useApifyProxy: true,
      },
    },
    maxItems: 10,
  })

  assert.equal(result.backend, 'apify')
  assert.equal(result.actorId, 'apify/website-content-crawler')
  assert.deepEqual(result.ingestedImages, [])
  assert.match(result.summary, /^Crawled 1 page starting from https:\/\/example\.com\//)
  assert.deepEqual(result.results, [
    {
      url: 'https://example.com/',
      title: 'Example',
      languageCode: 'en',
      screenshotUrl: null,
      imageUrls: [],
      textPreview: 'Example website text.',
      markdownPreview: '# Example',
      loadedUrl: 'https://example.com/',
      loadedTime: '2026-06-04T12:00:00.000Z',
      depth: 0,
      statusCode: 200,
    },
  ])
  assert.equal(
    buildCuratedApifyMcpToolResult(result).content.filter((entry) => entry.type === 'image').length,
    0,
  )
})

test('Reddit runtime does not report restricted metadata as real values', async (t) => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        operation: 'scrape',
        actorId: 'automation-lab/reddit-scraper',
        results: [
          {
            type: 'post',
            id: '1vkz6bp',
            title: 'Genuine use cases for the average, every day user?',
            subreddit: 'hermesagent',
            score: 0,
            upvoteRatio: 0,
            numComments: 0,
            createdAt: '2026-08-17T22:31:29.630Z',
            scrapedAt: '2026-08-17T22:31:26.629Z',
            url: 'https://www.reddit.com/r/hermesagent/comments/1vkz6bp/genuine_use_cases/',
            warnings: [
              'Some fields are limited because Reddit restricts automated access.',
            ],
          },
          {
            type: 'post',
            id: 'real-zero',
            title: 'A new post with no comments',
            subreddit: 'example',
            score: 0,
            upvoteRatio: 0,
            numComments: 0,
            createdAt: '2026-08-17T20:00:00.000Z',
            scrapedAt: '2026-08-17T20:01:00.000Z',
            url: 'https://www.reddit.com/r/example/comments/real-zero/new_post/',
          },
        ],
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    )

  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const result = await runCuratedApifyApp('reddit', {
    operation: 'search',
    searchQuery: 'useful agents',
    maxResults: 2,
  })

  assert.equal(result.results[0].score, null)
  assert.equal(result.results[0].upvoteRatio, null)
  assert.equal(result.results[0].numComments, null)
  assert.equal(result.results[0].createdAt, null)
  assert.equal(result.results[1].score, 0)
  assert.equal(result.results[1].numComments, 0)
  assert.equal(result.results[1].createdAt, '2026-08-17T20:00:00.000Z')
})

test('google search runtime normalizes locale codes for Apify', async (t) => {
  const originalFetch = globalThis.fetch
  const fetchCalls = []

  globalThis.fetch = async (url, init) => {
    fetchCalls.push({
      url,
      method: init?.method,
      headers: init?.headers,
      body: JSON.parse(init?.body ?? '{}'),
    })

    return new Response(
      JSON.stringify({
        operation: 'run',
        actorId: 'apify/google-search-scraper',
        results: [
          {
            searchQuery: { term: 'ai productivity' },
            organicResults: [
              {
                title: 'Example result',
                url: 'https://example.com/news',
                displayedUrl: 'example.com/news',
                description: 'A short result description.',
                position: 1,
              },
            ],
          },
        ],
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    )
  }

  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const result = await runCuratedApifyApp('google-search-results', {
    query: 'ai productivity',
    maxItems: 5,
    countryCode: 'US',
    languageCode: 'EN',
  })

  assert.equal(fetchCalls.length, 1)
  assert.equal(fetchCalls[0].url, API_URL)
  assert.equal(fetchCalls[0].method, 'POST')
  assert.deepEqual(fetchCalls[0].body.actorInput, {
    queries: 'ai productivity',
    maxPagesPerQuery: 1,
    resultsPerPage: 5,
    countryCode: 'us',
    languageCode: 'en',
    mobileResults: false,
  })
  assert.deepEqual(result.results, [
    {
      title: 'Example result',
      url: 'https://example.com/news',
      displayedUrl: 'example.com/news',
      description: 'A short result description.',
      position: 1,
      query: 'ai productivity',
    },
  ])
})

test('website crawler screenshots switch to Firefox Playwright', async (t) => {
  const originalFetch = globalThis.fetch
  const fetchCalls = []

  globalThis.fetch = async (url, init) => {
    fetchCalls.push({
      url,
      method: init?.method,
      headers: init?.headers,
      body: JSON.parse(init?.body ?? '{}'),
    })

    return new Response(
      JSON.stringify({
        operation: 'run',
        actorId: 'apify/website-content-crawler',
        results: [
          {
            url: 'https://example.com/',
            screenshotUrl: 'https://api.apify.com/screenshot-1.jpg',
            metadata: { title: 'Example', languageCode: 'en' },
            text: 'Example website text.',
            markdown: '# Example',
            crawl: {
              loadedUrl: 'https://example.com/',
              loadedTime: '2026-06-04T12:00:00.000Z',
              depth: 0,
              httpStatusCode: 200,
            },
          },
        ],
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    )
  }

  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const result = await runCuratedApifyApp('website-content-crawler', {
    startUrl: 'https://example.com/',
    maxItems: 2,
    maxDepth: 1,
    includeImageUrls: true,
  })

  assert.deepEqual(fetchCalls[0].body.actorInput, {
    startUrls: [{ url: 'https://example.com/' }],
    maxCrawlPages: 2,
    maxResults: 2,
    maxCrawlDepth: 1,
    saveMarkdown: true,
    saveScreenshots: true,
    crawlerType: 'playwright:firefox',
    proxyConfiguration: {
      useApifyProxy: true,
    },
  })
  assert.deepEqual(result.results[0].imageUrls, [
    'https://api.apify.com/screenshot-1.jpg',
  ])
  assert.equal(result.results[0].screenshotUrl, 'https://api.apify.com/screenshot-1.jpg')
})

test('website crawler ingestImages returns MCP image content', async (t) => {
  const originalFetch = globalThis.fetch
  const fetchCalls = []

  globalThis.fetch = async (url, init) => {
    fetchCalls.push({
      url,
      body: init?.body ? JSON.parse(init.body) : null,
    })

    if (url === API_URL) {
      return new Response(
        JSON.stringify({
          operation: 'run',
          actorId: 'apify/website-content-crawler',
          results: [
            {
              url: 'https://example.com/',
              screenshotUrl: 'https://api.apify.com/screenshot-1.jpg',
              metadata: { title: 'Example' },
              text: 'Example website text.',
              crawl: { loadedUrl: 'https://example.com/', depth: 0 },
            },
          ],
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    }

    return new Response(JPEG_BYTES, {
      status: 200,
      headers: { 'Content-Type': 'image/jpeg' },
    })
  }

  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const result = await runCuratedApifyApp('website-content-crawler', {
    startUrl: 'https://example.com/',
    maxItems: 1,
    maxDepth: 0,
    ingestImages: true,
  })
  const toolResult = buildCuratedApifyMcpToolResult(result)

  assert.equal(fetchCalls.length, 2)
  assert.equal(fetchCalls[0].body.actorInput.saveScreenshots, true)
  assert.equal(fetchCalls[0].body.actorInput.crawlerType, 'playwright:firefox')
  assert.deepEqual(
    toolResult.content.filter((entry) => entry.type === 'image'),
    [
      {
        type: 'image',
        data: JPEG_BYTES.toString('base64'),
        mimeType: 'image/jpeg',
      },
    ],
  )
})

test('website crawler persists ingested images under imageOutDir', async (t) => {
  const originalFetch = globalThis.fetch
  const outputDirectory = await fsp.mkdtemp(
    path.join(process.cwd(), '.tmp-curated-images-'),
  )
  const outputRelativeDirectory = path.relative(process.cwd(), outputDirectory)
  const outputToolDirectory = outputRelativeDirectory.split(path.sep).join(path.posix.sep)

  globalThis.fetch = async (url) => {
    if (url === API_URL) {
      return new Response(
        JSON.stringify({
          operation: 'run',
          actorId: 'apify/website-content-crawler',
          results: [
            {
              url: 'https://example.com/',
              screenshotUrl: 'https://api.apify.com/screenshot-1.jpg',
              metadata: { title: 'Example' },
              text: 'Example website text.',
              crawl: { loadedUrl: 'https://example.com/', depth: 0 },
            },
          ],
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    }

    return new Response(JPEG_BYTES, {
      status: 200,
      headers: { 'Content-Type': 'image/jpeg' },
    })
  }

  t.after(async () => {
    globalThis.fetch = originalFetch
    await fsp.rm(outputDirectory, { recursive: true, force: true })
  })

  const result = await runCuratedApifyApp('website-content-crawler', {
    startUrl: 'https://example.com/',
    maxItems: 1,
    maxDepth: 0,
    ingestImages: true,
    imageOutDir: outputRelativeDirectory,
  })
  const toolResult = buildCuratedApifyMcpToolResult(result)
  const persistedPath = result.ingestedImages[0]?.path

  assert.ok(persistedPath)
  assert.equal(path.isAbsolute(persistedPath), false)
  assert.match(
    persistedPath,
    new RegExp(`^${escapeRegExp(outputToolDirectory)}/mcp-image-001-`),
  )
  assert.deepEqual(await fsp.readFile(path.join(process.cwd(), persistedPath)), JPEG_BYTES)
  assert.match(getMcpTextEvidence(toolResult), /reference_path: \.tmp-curated-images-/)
})

test('website crawler omits reference_path when imageOutDir is absent', async (t) => {
  const originalFetch = globalThis.fetch

  globalThis.fetch = async (url) => {
    if (url === API_URL) {
      return new Response(
        JSON.stringify({
          operation: 'run',
          actorId: 'apify/website-content-crawler',
          results: [
            {
              url: 'https://example.com/',
              screenshotUrl: 'https://api.apify.com/screenshot-1.jpg',
              metadata: { title: 'Example' },
              text: 'Example website text.',
              crawl: { loadedUrl: 'https://example.com/', depth: 0 },
            },
          ],
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    }

    return new Response(JPEG_BYTES, {
      status: 200,
      headers: { 'Content-Type': 'image/jpeg' },
    })
  }

  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const result = await runCuratedApifyApp('website-content-crawler', {
    startUrl: 'https://example.com/',
    maxItems: 1,
    maxDepth: 0,
    ingestImages: true,
  })
  const toolResult = buildCuratedApifyMcpToolResult(result)

  assert.equal(result.ingestedImages[0]?.path, undefined)
  assert.doesNotMatch(getMcpTextEvidence(toolResult), /reference_path:/)
})

test('website crawler rejects imageOutDir outside the workspace before fetching', async (t) => {
  const originalFetch = globalThis.fetch
  let fetchCount = 0

  globalThis.fetch = async () => {
    fetchCount += 1
    return new Response('{}', {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  t.after(() => {
    globalThis.fetch = originalFetch
  })

  await assert.rejects(
    () =>
      runCuratedApifyApp('website-content-crawler', {
        startUrl: 'https://example.com/',
        maxItems: 1,
        maxDepth: 0,
        ingestImages: true,
        imageOutDir: path.resolve(process.cwd(), '..', 'outside-workspace'),
      }),
    /imageOutDir must stay under the current workspace root/,
  )
  assert.equal(fetchCount, 0)
})

test('Pinterest ingestImages returns unique primary pin images', async (t) => {
  const originalFetch = globalThis.fetch
  const fetchCalls = []

  globalThis.fetch = async (url, init) => {
    fetchCalls.push({
      url,
      body: init?.body ? JSON.parse(init.body) : null,
    })

    if (url === API_URL) {
      return new Response(
        JSON.stringify({
          operation: 'search',
          actorId: 'fatihtahta/pinterest-scraper-search',
          results: [
            {
              pin_id: 'pin-1',
              title: 'Pin 1',
              pin_url: 'https://www.pinterest.com/pin/1/',
              media: {
                images: {
                  original: { url: 'https://i.pinimg.com/originals/pin-1.png' },
                  large: { url: 'https://i.pinimg.com/large/pin-1.png' },
                },
              },
            },
            {
              pin_id: 'pin-2',
              title: 'Pin 2',
              pin_url: 'https://www.pinterest.com/pin/2/',
              image_url: 'https://i.pinimg.com/originals/pin-2.png',
            },
          ],
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    }

    return new Response(PNG_BYTES, {
      status: 200,
      headers: { 'Content-Type': 'image/png' },
    })
  }

  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const result = await runCuratedApifyApp('pinterest', {
    queries: ['coffee shop interiors'],
    resultType: 'all-pins',
    maxItems: 2,
    ingestImages: true,
  })
  const toolResult = buildCuratedApifyMcpToolResult(result)
  const imageFetchUrls = fetchCalls
    .map((call) => call.url)
    .filter((url) => url !== API_URL)

  assert.deepEqual(fetchCalls[0].body.actorInput, {
    queries: ['coffee shop interiors'],
    type: 'all-pins',
    limit: 2,
    sentinent_analysis: false,
    content_analysis: false,
    proxyConfiguration: {
      useApifyProxy: true,
      apifyProxyGroups: ['RESIDENTIAL'],
    },
  })
  assert.deepEqual(result.results.map((entry) => entry.imageUrl), [
    'https://i.pinimg.com/originals/pin-1.png',
    'https://i.pinimg.com/originals/pin-2.png',
  ])
  assert.deepEqual(imageFetchUrls, [
    'https://i.pinimg.com/originals/pin-1.png',
    'https://i.pinimg.com/originals/pin-2.png',
  ])
  assert.equal(getMcpImageContent(toolResult).length, 2)
  assert.deepEqual(
    getMcpImageContent(toolResult)[0],
    {
      type: 'image',
      data: PNG_BYTES.toString('base64'),
      mimeType: 'image/png',
    },
  )
})

test('Pinterest ingestImages semantic QA fixture keeps visual proof in image content', async (t) => {
  const originalFetch = globalThis.fetch
  const fetchCalls = []

  globalThis.fetch = async (url, init) => {
    fetchCalls.push({
      url,
      body: init?.body ? JSON.parse(init.body) : null,
    })

    if (url === API_URL) {
      return new Response(
        JSON.stringify({
          operation: 'search',
          actorId: 'fatihtahta/pinterest-scraper-search',
          results: [
            {
              pin_id: 'pin-controlled-visual',
              title: 'Cafe brand moodboard',
              description: 'A saved visual reference for a cafe concept.',
              pin_url: 'https://www.pinterest.com/pin/controlled-visual/',
              image_url: 'https://i.pinimg.com/originals/controlled-visual.png',
            },
          ],
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    }

    return new Response(CONTROLLED_PIN_IMAGE_BYTES, {
      status: 200,
      headers: { 'Content-Type': 'image/png' },
    })
  }

  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const result = await runCuratedApifyApp('pinterest', {
    startUrls: ['https://www.pinterest.com/DoorTAGhq/'],
    resultType: 'all-pins',
    maxItems: 1,
    ingestImages: true,
  })
  const toolResult = buildCuratedApifyMcpToolResult(result)
  const imageContent = getMcpImageContent(toolResult)

  assert.equal(fetchCalls.length, 2)
  assert.deepEqual(fetchCalls[0].body.actorInput.startUrls, [
    'https://www.pinterest.com/DoorTAGhq/',
  ])
  assert.equal(fetchCalls[1].url, 'https://i.pinimg.com/originals/controlled-visual.png')
  assert.equal(imageContent.length, 1)
  assert.deepEqual(imageContent[0], {
    type: 'image',
    data: CONTROLLED_PIN_IMAGE_BYTES.toString('base64'),
    mimeType: 'image/png',
  })
  assert.doesNotMatch(getMcpTextEvidence(toolResult), PINTEREST_VISUAL_ONLY_TRAIT_PATTERN)
})

test('Pinterest ingests pin images by default', async (t) => {
  const originalFetch = globalThis.fetch
  const fetchCalls = []

  globalThis.fetch = async (url, init) => {
    fetchCalls.push({
      url,
      body: init?.body ? JSON.parse(init.body) : null,
    })

    if (url === API_URL) {
      return new Response(
        JSON.stringify({
          operation: 'search',
          actorId: 'fatihtahta/pinterest-scraper-search',
          results: [
            {
              pin_id: 'pin-1',
              title: 'Pin 1',
              pin_url: 'https://www.pinterest.com/pin/1/',
              image_url: 'https://i.pinimg.com/originals/pin-1.png',
            },
          ],
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    }

    return new Response(PNG_BYTES, {
      status: 200,
      headers: { 'Content-Type': 'image/png' },
    })
  }

  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const result = await runCuratedApifyApp('pinterest', {
    queries: ['coffee shop interiors'],
    resultType: 'all-pins',
    maxItems: 1,
  })
  const toolResult = buildCuratedApifyMcpToolResult(result)

  assert.equal(fetchCalls.length, 2)
  assert.equal(fetchCalls[1].url, 'https://i.pinimg.com/originals/pin-1.png')
  assert.deepEqual(result.results[0].imageUrls, [
    'https://i.pinimg.com/originals/pin-1.png',
  ])
  assert.equal(getMcpImageContent(toolResult).length, 1)
})

test('Pinterest ingestImages false returns text-only MCP content', async (t) => {
  const originalFetch = globalThis.fetch
  const fetchCalls = []

  globalThis.fetch = async (url, init) => {
    fetchCalls.push({
      url,
      body: init?.body ? JSON.parse(init.body) : null,
    })

    return new Response(
      JSON.stringify({
        operation: 'search',
        actorId: 'fatihtahta/pinterest-scraper-search',
        results: [
          {
            pin_id: 'pin-1',
            title: 'Pin 1',
            pin_url: 'https://www.pinterest.com/pin/1/',
            image_url: 'https://i.pinimg.com/originals/pin-1.png',
          },
        ],
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    )
  }

  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const result = await runCuratedApifyApp('pinterest', {
    queries: ['coffee shop interiors'],
    resultType: 'all-pins',
    maxItems: 1,
    ingestImages: false,
  })
  const toolResult = buildCuratedApifyMcpToolResult(result)

  assert.equal(fetchCalls.length, 1)
  assert.deepEqual(result.ingestedImages, [])
  assert.deepEqual(result.results[0].imageUrls, [
    'https://i.pinimg.com/originals/pin-1.png',
  ])
  assert.equal(getMcpImageContent(toolResult).length, 0)
})
