import assert from 'node:assert/strict'
import test from 'node:test'

import { createTestViteServer } from './vite-server.mjs'

const vite = await createTestViteServer()
const { buildToolGroups, hasToolProviderKey } = await vite.ssrLoadModule(
  '/src/components/apps-panel-model.ts',
)

test('optional provider keys enable only the corresponding tools', () => {
  const [linkedIn] = buildToolGroups(new Map(), ['linkedin'])
  const groups = [linkedIn.id, 'apify_actor_custom', '__builtin_svg', '__builtin_pdf', 'mcp_custom']
  const available = (apify, openai) =>
    groups.filter((id) => hasToolProviderKey(id, { apify, openai }))

  assert.deepEqual(available(false, false), ['__builtin_pdf', 'mcp_custom'])
  assert.deepEqual(available(true, false), [linkedIn.id, 'apify_actor_custom', '__builtin_pdf', 'mcp_custom'])
  assert.deepEqual(available(false, true), ['__builtin_svg', '__builtin_pdf', 'mcp_custom'])
  assert.deepEqual(available(true, true), groups)
})

test('installed curated app metadata is available before MCP status', () => {
  const groups = buildToolGroups(new Map(), [
    'google-search-results',
    'linkedin',
    'reddit',
  ])

  assert.deepEqual(
    groups.map((group) => ({
      id: group.id,
      name: group.name,
      iconUrl: group.iconUrl,
      toolName: group.tools[0]?.name,
    })),
    [
      {
        id: 'curated_app_google_search_results',
        name: 'Google Search',
        iconUrl: '/icons/apps/google-search.webp',
        toolName: 'google_search_results',
      },
      {
        id: 'curated_app_linkedin',
        name: 'LinkedIn',
        iconUrl: '/icons/apps/linkedin.png',
        toolName: 'linkedin',
      },
      {
        id: 'curated_app_reddit',
        name: 'Reddit',
        iconUrl: '/icons/reddit.png',
        toolName: 'reddit',
      },
    ],
  )
})

test('live MCP status enriches one existing curated app group', () => {
  const groups = buildToolGroups(
    new Map([
      [
        'marble_curated_apps',
        {
          name: 'marble_curated_apps',
          tools: {
            linkedin: {
              name: 'linkedin',
              title: 'LinkedIn Live',
              description: 'Live LinkedIn description.',
            },
          },
          resources: [],
          resourceTemplates: [],
        },
      ],
    ]),
    ['linkedin'],
  )

  assert.equal(groups.length, 1)
  assert.equal(groups[0].id, 'curated_app_linkedin')
  assert.equal(groups[0].tools[0].displayName, 'LinkedIn Live')
  assert.equal(groups[0].tools[0].description, 'Live LinkedIn description.')
})

test('shared MCP status does not expose uninstalled curated apps', () => {
  const groups = buildToolGroups(
    new Map([
      [
        'marble_curated_apps',
        {
          name: 'marble_curated_apps',
          tools: {
            reddit: {
              name: 'reddit',
              title: 'Reddit',
              description: 'Search Reddit.',
            },
          },
          resources: [],
          resourceTemplates: [],
        },
      ],
    ]),
    [],
  )

  assert.deepEqual(groups, [])
})

test('generic MCP groups use server-provided icons', () => {
  const groups = buildToolGroups(
    new Map([
      [
        'posthog',
        {
          name: 'posthog',
          serverInfo: {
            icons: [
              {
                src: 'https://mcp.posthog.com/icon.png',
                mimeType: 'image/png',
              },
            ],
          },
          tools: {
            query: {
              name: 'query',
              icons: [{ src: 'https://mcp.posthog.com/query.png' }],
            },
          },
          resources: [],
          resourceTemplates: [],
        },
      ],
    ]),
    [],
    { includeUncatalogedMcp: true },
  )

  assert.equal(groups[0].iconUrl, 'https://mcp.posthog.com/icon.png')
})

test('generic MCP groups prefer saved custom display metadata', () => {
  const groups = buildToolGroups(
    new Map([
      [
        'playwright',
        {
          name: 'playwright',
          displayMetadata: {
            displayName: 'Playwright',
            description: 'Browser automation.',
            brandDomain: 'playwright.dev',
            sourceUrl: null,
            iconSource: 'favicon',
            iconUrl: 'data:image/png;base64,iVBORw0KGgo=',
          },
          tools: {
            navigate: {
              name: 'navigate',
            },
          },
          resources: [],
          resourceTemplates: [],
        },
      ],
    ]),
    [],
    { includeUncatalogedMcp: true },
  )

  assert.equal(groups[0].name, 'Playwright')
  assert.equal(
    groups[0].iconUrl,
    'data:image/png;base64,iVBORw0KGgo=',
  )
})

test('generic MCP groups fall back to safe tool icons', () => {
  const groups = buildToolGroups(
    new Map([
      [
        'custom-server',
        {
          name: 'custom-server',
          tools: {
            unsafe: {
              name: 'unsafe',
              icons: [{ src: 'javascript:alert(1)' }],
            },
            useful: {
              name: 'useful',
              icons: [{ src: 'https://example.com/useful.webp' }],
            },
          },
          resources: [],
          resourceTemplates: [],
        },
      ],
    ]),
    [],
    { includeUncatalogedMcp: true },
  )

  assert.equal(groups[0].iconUrl, 'https://example.com/useful.webp')
})
