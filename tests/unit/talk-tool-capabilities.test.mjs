import assert from 'node:assert/strict'
import test from 'node:test'

import { CURATED_APIFY_MCP_TOOL_DESCRIPTIONS_BY_APP_ID } from '../../electron/prompts/curated-apify-app-prompts.mjs'

import {
  buildTalkAvailableToolsForGroups,
  buildTalkExecutionToolsFromMcpServerStatuses,
  getTalkExecutionToolContextCounts,
  normalizeTalkAvailableTools,
  normalizeTalkExecutionTools,
} from '../../shared/talk-tool-capabilities.js'

test('Talk available tools use the installed tool capability description', () => {
  const instagramDescription = CURATED_APIFY_MCP_TOOL_DESCRIPTIONS_BY_APP_ID['instagram-scraper']
  const tools = buildTalkAvailableToolsForGroups([
    {
      id: 'curated_app_instagram_scraper',
      name: 'Instagram',
      tools: [
        {
          displayName: 'Instagram Scraper',
          description: instagramDescription,
        },
      ],
    },
  ])

  assert.deepEqual(tools, [
    {
      id: 'curated_app_instagram_scraper',
      name: 'Instagram',
      description: instagramDescription,
    },
  ])
  assert.match(tools[0].description, /operation search_posts/)
  assert.match(tools[0].description, /popular Reels/)
})

test('Talk available tools describe every distinct capability in a tool group', () => {
  const tools = buildTalkAvailableToolsForGroups([
    {
      id: 'gmail',
      name: 'Gmail',
      tools: [
        {
          displayName: 'Read From App',
          description: 'Search and read enabled Gmail data.',
        },
        {
          displayName: 'Run App Action',
          description: 'Create drafts and send messages through Gmail.',
        },
        {
          displayName: 'Duplicate Read Tool',
          description: 'Search and read enabled Gmail data.',
        },
      ],
    },
  ])

  assert.equal(
    tools[0]?.description,
    [
      'Read From App: Search and read enabled Gmail data.',
      'Run App Action: Create drafts and send messages through Gmail.',
    ].join('\n'),
  )
})

test('Talk preserves current curated capability descriptions', () => {
  const description = 'L'.repeat(5000)
  const tools = normalizeTalkAvailableTools([
    {
      id: 'curated_app_linkedin',
      name: 'LinkedIn',
      description,
    },
  ])

  assert.equal(tools[0]?.description, description)
})

test('Talk execution tools include hidden Marble and unselected MCP tools', () => {
  const tools = buildTalkExecutionToolsFromMcpServerStatuses([
    {
      name: 'playwright',
      serverInfo: { title: 'Playwright' },
      tools: {
        browser_click: {
          name: 'browser_click',
          title: 'Click',
          description: 'Click an element on the current page.',
          inputSchema: {
            type: 'object',
            properties: { element: { type: 'string' } },
          },
        },
      },
    },
    {
      name: 'marble_tools',
      serverInfo: { title: 'Marble Tools' },
      tools: {
        run_browser_script: {
          name: 'run_browser_script',
          title: 'Run Browser Script',
          description: 'Load an HTTP page and run browser-side JavaScript.',
          inputSchema: {
            type: 'object',
            properties: { url: { type: 'string' } },
          },
        },
      },
    },
  ])

  assert.deepEqual(
    tools.map((tool) => `${tool.serverName}:${tool.name}`),
    ['marble_tools:run_browser_script', 'playwright:browser_click'],
  )
  assert.equal(tools[0]?.serverTitle, 'Marble Tools')
  assert.deepEqual(getTalkExecutionToolContextCounts(tools), {
    serverCount: 2,
    toolCount: 2,
    schemaCount: 2,
  })
})

test('Talk execution tools omit broken servers and mark sign-in requirements', () => {
  const tools = buildTalkExecutionToolsFromMcpServerStatuses([
    {
      name: 'reddit',
      authStatus: 'notLoggedIn',
      tools: {
        create_comment: {
          name: 'create_comment',
          description: 'Create a Reddit comment.',
        },
      },
    },
    {
      name: 'broken_server',
      transportError: 'Connection failed.',
      tools: {
        unavailable_tool: {
          name: 'unavailable_tool',
          description: 'This tool cannot currently run.',
        },
      },
    },
  ])

  assert.deepEqual(tools, [
    {
      serverName: 'reddit',
      name: 'create_comment',
      description: 'Create a Reddit comment.',
      requiresSignIn: true,
    },
  ])
})

test('Talk execution tool normalization rejects invalid and duplicate entries', () => {
  const tools = normalizeTalkExecutionTools([
    { serverName: 'marble_tools', name: 'read_pdf' },
    { serverName: 'marble_tools', name: 'read_pdf', title: 'Duplicate' },
    { serverName: '', name: 'missing_server' },
    null,
  ])

  assert.deepEqual(tools, [{ serverName: 'marble_tools', name: 'read_pdf' }])
})
