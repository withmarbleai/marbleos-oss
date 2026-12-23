import assert from 'node:assert/strict'
import test from 'node:test'

import {
  formatCuratedApifyLabel,
  getMcpToolCallPresentation,
} from '../../src/lib/tool-call-presentation.ts'

const playwrightCall = {
  kind: 'mcp-tool-call',
  callId: 'call-1',
  server: 'playwright',
  tool: 'browser_snapshot',
  arguments: {},
  result: null,
  error: null,
  running: true,
}

test('cached server metadata supplies a tool call icon before tools load', () => {
  const presentation = getMcpToolCallPresentation(playwrightCall, [
    {
      id: 'mcp_playwright',
      name: 'Playwright',
      mcpServerName: 'playwright',
      iconUrl: 'cached-playwright.svg',
      color: '#45ba63',
      tools: [],
    },
  ])

  assert.deepEqual(presentation, {
    label: 'Playwright: Browser Snapshot',
    iconUrl: 'cached-playwright.svg',
  })
})

test('live tool metadata replaces the cached server presentation', () => {
  const presentation = getMcpToolCallPresentation(playwrightCall, [
    {
      id: 'mcp_playwright',
      name: 'Playwright',
      mcpServerName: 'playwright',
      iconUrl: 'live-playwright.svg',
      color: '#45ba63',
      tools: [
        {
          name: 'browser_snapshot',
          displayName: 'Page snapshot',
          description: 'Read the current page.',
          iconUrl: 'live-snapshot.svg',
          examples: [],
        },
      ],
    },
  ])

  assert.deepEqual(presentation, {
    label: 'Playwright: Page snapshot',
    iconUrl: 'live-snapshot.svg',
  })
})

test('Instagram topic search has an operation-specific presentation', () => {
  const label = formatCuratedApifyLabel('instagram-scraper', {
    operation: 'search_posts',
    search: 'sustainable travel',
  })

  assert.equal(label, 'Search Instagram posts for sustainable travel')
})

test('Instagram legacy search presentation still uses its source type', () => {
  const label = formatCuratedApifyLabel('instagram-scraper', {
    operation: 'run',
    search: 'bookstagram',
    searchType: 'hashtag',
  })

  assert.equal(label, 'Search Instagram hashtags for bookstagram')
})
