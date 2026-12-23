import assert from 'node:assert/strict'
import test from 'node:test'

import {
  cacheTalkMcpToolGroups,
  getTalkPinnedToolIds,
  getTalkPinnedToolPresentation,
  loadTalkCachedMcpToolGroups,
  loadTalkPinnedToolIds,
  mergeTalkCachedMcpToolGroups,
  pinAvailableTalkTools,
  pinTalkTool,
  saveTalkCachedMcpToolGroups,
  saveTalkPinnedToolIds,
  TALK_CACHED_MCP_TOOL_GROUPS_STORAGE_KEY,
  TALK_PINNED_TOOL_IDS_STORAGE_KEY,
  unpinTalkTool,
  updateTalkCachedMcpToolGroups,
} from '../../src/components/talk-mode/widgets/tool-inventory-model.ts'

const availableToolIds = [
  'sheets',
  'gmail',
  'search',
  'web',
  'pdf',
  'html',
  'slides',
]

test('every available tool is pinned before customization', () => {
  assert.deepEqual(
    getTalkPinnedToolIds(null, availableToolIds),
    availableToolIds,
  )
})

test('pinned tools keep their chosen order and omit unavailable ids', () => {
  assert.deepEqual(
    getTalkPinnedToolIds(
      ['pdf', 'removed-tool', 'gmail', 'pdf', 'slides'],
      availableToolIds,
    ),
    ['pdf', 'gmail', 'slides'],
  )
})

test('pinning appends an inventory tool without a slot limit', () => {
  assert.deepEqual(pinTalkTool(['sheets', 'gmail'], 'pdf'), [
    'sheets',
    'gmail',
    'pdf',
  ])

  assert.deepEqual(pinTalkTool(availableToolIds, 'notion'), [
    ...availableToolIds,
    'notion',
  ])
  assert.equal(pinTalkTool(availableToolIds, 'slides'), availableToolIds)
})

test('newly connected tools append to the saved pinned order', () => {
  const connectedToolId = 'composio_toolkit_linear'
  const nextAvailableToolIds = [...availableToolIds, connectedToolId]

  assert.deepEqual(
    pinAvailableTalkTools(
      ['gmail', 'pdf'],
      nextAvailableToolIds,
      [connectedToolId],
    ),
    ['gmail', 'pdf', connectedToolId],
  )
  assert.deepEqual(
    pinAvailableTalkTools(
      ['gmail', connectedToolId],
      nextAvailableToolIds,
      [connectedToolId],
    ),
    ['gmail', connectedToolId],
  )
})

test('unpinning returns only the requested tool to the inventory', () => {
  assert.deepEqual(
    unpinTalkTool(['sheets', 'gmail', 'pdf'], 'gmail'),
    ['sheets', 'pdf'],
  )
})

test('pinned tool preferences round-trip through local storage', () => {
  const values = new Map()
  const storage = {
    getItem(key) {
      return values.get(key) ?? null
    },
    setItem(key, value) {
      values.set(key, value)
    },
  }

  assert.equal(loadTalkPinnedToolIds(storage), null)

  saveTalkPinnedToolIds(storage, ['gmail', 'pdf'])

  assert.equal(
    values.get(TALK_PINNED_TOOL_IDS_STORAGE_KEY),
    '["gmail","pdf"]',
  )
  assert.deepEqual(loadTalkPinnedToolIds(storage), ['gmail', 'pdf'])
})

test('an empty pinned tool preference remains distinct from no preference', () => {
  const storage = {
    getItem() {
      return '[]'
    },
  }

  assert.deepEqual(loadTalkPinnedToolIds(storage), [])
})

test('invalid pinned tool preferences fail validation', () => {
  const storage = {
    getItem() {
      return '{"pinnedToolIds":"gmail"}'
    },
  }

  assert.throws(
    () => loadTalkPinnedToolIds(storage),
    /must be a string array/,
  )
})

test('MCP tool presentation metadata round-trips through local storage', () => {
  const values = new Map()
  const storage = {
    getItem(key) {
      return values.get(key) ?? null
    },
    setItem(key, value) {
      values.set(key, value)
    },
  }
  const cachedGroups = cacheTalkMcpToolGroups([
    {
      id: 'mcp_playwright',
      name: 'Playwright',
      mcpServerName: 'playwright',
      iconUrl: 'data:image/png;base64,iVBORw0KGgo=',
      color: '#45ba63',
      tools: [
        {
          name: 'navigate',
          displayName: 'Navigate',
          description: '',
          examples: [],
        },
      ],
    },
    {
      id: 'gmail',
      name: 'Gmail',
      iconUrl: '/gmail.png',
      color: '#ea4335',
      tools: [],
    },
  ])

  assert.deepEqual(cachedGroups, [
    {
      id: 'mcp_playwright',
      name: 'Playwright',
      mcpServerName: 'playwright',
      iconUrl: 'data:image/png;base64,iVBORw0KGgo=',
      color: '#45ba63',
    },
  ])

  saveTalkCachedMcpToolGroups(storage, cachedGroups)

  assert.equal(
    values.get(TALK_CACHED_MCP_TOOL_GROUPS_STORAGE_KEY),
    JSON.stringify(cachedGroups),
  )
  assert.deepEqual(loadTalkCachedMcpToolGroups(storage), cachedGroups)
})

test('invalid cached MCP tool presentation metadata fails validation', () => {
  const storage = {
    getItem() {
      return '[{"id":"mcp_playwright","name":"Playwright"}]'
    },
  }

  assert.throws(
    () => loadTalkCachedMcpToolGroups(storage),
    /must use the expected fields/,
  )
})

test('cached pinned MCP tools remain visible until live groups replace them', () => {
  const cachedGroups = [
    {
      id: 'mcp_playwright',
      name: 'Playwright',
      mcpServerName: 'playwright',
      iconUrl: 'data:image/png;base64,iVBORw0KGgo=',
      color: '#45ba63',
    },
  ]
  const cachedPresentation = getTalkPinnedToolPresentation(
    ['mcp_playwright'],
    [],
    cachedGroups,
  )

  assert.equal(cachedPresentation.groups[0].name, 'Playwright')
  assert.deepEqual(cachedPresentation.groups[0].tools, [])
  assert.deepEqual([...cachedPresentation.cachedToolIds], ['mcp_playwright'])

  const liveGroup = {
    ...cachedGroups[0],
    tools: [
      {
        name: 'navigate',
        displayName: 'Navigate',
        description: 'Open a page.',
        examples: [],
      },
    ],
  }
  const livePresentation = getTalkPinnedToolPresentation(
    ['mcp_playwright'],
    [liveGroup],
    cachedGroups,
  )

  assert.equal(livePresentation.groups[0], liveGroup)
  assert.deepEqual([...livePresentation.cachedToolIds], [])
})

test('cached MCP groups fill presentation gaps without replacing live groups', () => {
  const cachedGroups = [
    {
      id: 'mcp_playwright',
      name: 'Playwright',
      mcpServerName: 'playwright',
      iconUrl: 'cached-playwright.svg',
      color: '#45ba63',
    },
    {
      id: 'mcp_airtable',
      name: 'Airtable',
      mcpServerName: 'airtable',
      iconUrl: 'cached-airtable.svg',
      color: '#7aacca',
    },
  ]
  const livePlaywright = {
    ...cachedGroups[0],
    iconUrl: 'live-playwright.svg',
    tools: [],
  }

  assert.deepEqual(
    mergeTalkCachedMcpToolGroups([livePlaywright], cachedGroups),
    [
      livePlaywright,
      {
        ...cachedGroups[1],
        tools: [],
      },
    ],
  )
})

test('cached MCP tools are pruned after their server is removed', () => {
  const current = [
    {
      id: 'mcp_playwright',
      name: 'Playwright',
      mcpServerName: 'playwright',
      iconUrl: 'data:image/png;base64,iVBORw0KGgo=',
      color: '#45ba63',
    },
    {
      id: 'mcp_airtable',
      name: 'Airtable',
      mcpServerName: 'airtable',
      iconUrl: 'data:image/x-icon;base64,AAABAA==',
      color: '#7aacca',
    },
  ]

  const next = updateTalkCachedMcpToolGroups(
    current,
    [],
    new Set(['playwright']),
  )

  assert.deepEqual(next, [current[0]])
})
