import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createTestViteServer } from './vite-server.mjs'
import { createCustomWidgetRefreshState } from '../../shared/custom-widget-refresh.js'

const server = await createTestViteServer()
const {
  clearTalkCustomFeedWidgetLocalStorage,
  loadTalkCustomFeedWidgets,
  removeTalkHardcodedWidgets,
} = await server.ssrLoadModule(
  '/src/components/talk-mode/widgets/custom-feed-widget-model.ts',
)
const { getTalkCustomWidgetTemplate } = await server.ssrLoadModule(
  '/src/components/talk-mode/widgets/custom-feed-widget-templates.ts',
)

const WORKSPACE_ROOT = '/tmp/custom-widget-storage-test'
const V7_KEY = `marbleos:talk:custom-feed-widgets:v7:${WORKSPACE_ROOT}`
const V6_KEY = `marbleos:talk:custom-feed-widgets:v6:${WORKSPACE_ROOT}`
const V5_KEY = `marbleos:talk:custom-feed-widgets:v5:${WORKSPACE_ROOT}`
const V4_KEY = `marbleos:talk:custom-feed-widgets:v4:${WORKSPACE_ROOT}`

function createStorage(entries = []) {
  const values = new Map(entries)
  const writes = []
  const removals = []
  return {
    getItem(key) {
      return values.get(key) ?? null
    },
    setItem(key, value) {
      values.set(key, value)
      writes.push({ key, value })
    },
    removeItem(key) {
      values.delete(key)
      removals.push(key)
    },
    values,
    writes,
    removals,
  }
}

function createFeedItem(index, { includeActions = true } = {}) {
  return {
    source: 'Test source',
    title: `Item ${index}`,
    summary: null,
    url: `https://example.com/items/${index}`,
    publishedAt: null,
    metrics: [],
    ...(includeActions ? { actions: [] } : {}),
  }
}

function createWidget(index, itemCount, options = {}) {
  return {
    boardId: 'board-default',
    minimized: false,
    config: {
      id: `widget-${index}`,
      templateId: null,
      name: `Widget ${index}`,
      instructions: 'Load the requested test records.',
      connectionIds: ['test-connection'],
      display: 'feed',
      layout: 'feed-list',
    },
    result: {
      display: 'feed',
      updatedAt: '2026-08-28T12:00:00.000Z',
      items: Array.from({ length: itemCount }, (_, itemIndex) =>
        createFeedItem(itemIndex, options),
      ),
    },
    position: { x: index * 20, y: 118 },
  }
}

function createStoredRedditStarter() {
  const template = getTalkCustomWidgetTemplate('reddit-discussions')
  return {
    ...createWidget(0, 0),
    config: {
      id: 'starter-reddit-feed',
      templateId: template.id,
      name: 'Reddit',
      instructions: template.instructions,
      connectionIds: [template.connections[0].id],
      display: template.display,
      layout: template.layout,
    },
    result: null,
  }
}

test('new and explicitly empty workspaces load without automatic widgets', () => {
  for (const storage of [createStorage(), createStorage([[V7_KEY, '[]']])]) {
    assert.deepEqual(
      removeTalkHardcodedWidgets(loadTalkCustomFeedWidgets(storage, WORKSPACE_ROOT)),
      [],
    )
    assert.deepEqual(storage.writes, [])
  }
})

test('workspace load removes persisted demos without changing user widgets', () => {
  const fundNation = createWidget(0, 3)
  fundNation.config.id = 'fund-nation-funder-matches-demo'
  fundNation.boardId = 'board-secondary'
  fundNation.minimized = true
  const userWidget = createWidget(1, 2)
  userWidget.config.name = 'Fund-Nation Matches'
  const stored = [fundNation, createStoredRedditStarter(), userWidget]
  const storage = createStorage([[V7_KEY, JSON.stringify(stored)]])

  const retained = removeTalkHardcodedWidgets(
    loadTalkCustomFeedWidgets(storage, WORKSPACE_ROOT),
  )

  assert.deepEqual(retained, [{ ...userWidget, refreshState: createCustomWidgetRefreshState(userWidget.result.updatedAt) }])
  assert.deepEqual(removeTalkHardcodedWidgets(retained), retained)
})

test('retiring Reddit starters preserves saved results and user changes', () => {
  const starter = createStoredRedditStarter()
  const customizedWidgets = [
    { ...starter, result: createWidget(0, 2).result },
    ...[
      { name: 'Space recent posts' },
      { instructions: 'Show five space posts.' },
      { connectionIds: ['other-connection'] },
      { templateId: null },
      { display: 'numbers', layout: 'numbers-highlight' },
      { id: 'user-created-reddit-widget' },
    ].map((config) => ({ ...starter, config: { ...starter.config, ...config } })),
  ]

  for (const widget of customizedWidgets) {
    const storage = createStorage([[V7_KEY, JSON.stringify([widget])]])
    assert.deepEqual(
      removeTalkHardcodedWidgets(loadTalkCustomFeedWidgets(storage, WORKSPACE_ROOT)),
      [{ ...widget, refreshState: createCustomWidgetRefreshState(widget.result?.updatedAt ?? null) }],
    )
  }
})

test('current widget storage accepts Feed results above 15 items', () => {
  const currentWidgets = Array.from({ length: 9 }, (_, index) =>
    createWidget(index, index === 6 ? 50 : 2),
  )
  const oldWidgets = Array.from({ length: 7 }, (_, index) =>
    createWidget(index, 2, { includeActions: false }),
  )
  const storage = createStorage([
    [V7_KEY, JSON.stringify(currentWidgets)],
    [V4_KEY, JSON.stringify(oldWidgets)],
  ])

  const loaded = loadTalkCustomFeedWidgets(storage, WORKSPACE_ROOT)

  assert.equal(loaded.length, 9)
  assert.equal(loaded[6].result.items.length, 50)
  assert.deepEqual(storage.writes, [])
})

test('invalid current widget storage is not replaced by an older version', () => {
  const invalidCurrentWidgets = [
    {
      ...createWidget(0, 2),
      config: { ...createWidget(0, 2).config, connectionIds: [] },
    },
  ]
  const originalValue = JSON.stringify(invalidCurrentWidgets)
  const storage = createStorage([
    [V7_KEY, originalValue],
    [V6_KEY, JSON.stringify([createWidget(1, 2)])],
  ])

  assert.throws(
    () => loadTalkCustomFeedWidgets(storage, WORKSPACE_ROOT),
    /expected fields/,
  )
  assert.equal(storage.values.get(V7_KEY), originalValue)
  assert.deepEqual(storage.writes, [])
})

test('version 6 widget storage adds layout and minimized state', () => {
  const oldWidgets = [createWidget(0, 2)].map(({ minimized, ...widget }) => {
    const { layout, ...config } = widget.config
    return { ...widget, config }
  })
  const storage = createStorage([[V6_KEY, JSON.stringify(oldWidgets)]])

  const loaded = loadTalkCustomFeedWidgets(storage, WORKSPACE_ROOT)

  assert.equal(loaded[0].config.layout, 'feed-list')
  assert.equal(loaded[0].minimized, false)
  assert.equal(storage.writes.length, 1)
  assert.equal(storage.writes[0].key, V7_KEY)
})

test('version 6 widget storage preserves current layout and minimized state', () => {
  const storage = createStorage([
    [V6_KEY, JSON.stringify([{ ...createWidget(0, 2), minimized: true }])],
  ])

  const loaded = loadTalkCustomFeedWidgets(storage, WORKSPACE_ROOT)

  assert.equal(loaded[0].config.layout, 'feed-list')
  assert.equal(loaded[0].minimized, true)
  assert.equal(storage.writes.length, 1)
  assert.equal(storage.writes[0].key, V7_KEY)
})

test('version 5 widget storage adds persisted minimized state', () => {
  const oldWidgets = [createWidget(0, 2)].map(({ minimized, ...widget }) => {
    const { layout, ...config } = widget.config
    return { ...widget, config }
  })
  const storage = createStorage([[V5_KEY, JSON.stringify(oldWidgets)]])

  const loaded = loadTalkCustomFeedWidgets(storage, WORKSPACE_ROOT)

  assert.equal(loaded[0].minimized, false)
  assert.equal(storage.writes.length, 1)
  assert.equal(storage.writes[0].key, V7_KEY)
})

test('older widget storage migrates only when current storage is absent', () => {
  const oldWidgets = [createWidget(0, 2, { includeActions: false })].map(
    ({ minimized, ...widget }) => {
      const { layout, ...config } = widget.config
      return { ...widget, config }
    },
  )
  const storage = createStorage([[V4_KEY, JSON.stringify(oldWidgets)]])

  const loaded = loadTalkCustomFeedWidgets(storage, WORKSPACE_ROOT)

  assert.equal(loaded.length, 1)
  assert.deepEqual(loaded[0].result.items[0].actions, [])
  assert.equal(storage.writes.length, 1)
  assert.equal(storage.writes[0].key, V7_KEY)
})

test('current widget storage preserves minimized widgets', () => {
  const storage = createStorage([
    [V7_KEY, JSON.stringify([{ ...createWidget(0, 2), minimized: true }])],
  ])

  const loaded = loadTalkCustomFeedWidgets(storage, WORKSPACE_ROOT)

  assert.equal(loaded[0].minimized, true)
  assert.deepEqual(storage.writes, [])
})

test('current widget storage adds a default layout when it is missing', () => {
  const widget = createWidget(0, 2)
  const { layout, ...config } = widget.config
  const storage = createStorage([
    [V7_KEY, JSON.stringify([{ ...widget, config }])],
  ])

  const loaded = loadTalkCustomFeedWidgets(storage, WORKSPACE_ROOT)

  assert.equal(loaded[0].config.layout, 'feed-list')
  assert.equal(storage.writes.length, 1)
  assert.equal(storage.writes[0].key, V7_KEY)
})

test('SQLite import clears current and legacy version 6 storage', () => {
  const storage = createStorage([
    [V7_KEY, JSON.stringify([createWidget(0, 2)])],
    [V6_KEY, JSON.stringify([createWidget(1, 2)])],
  ])

  clearTalkCustomFeedWidgetLocalStorage(storage, WORKSPACE_ROOT)

  assert.equal(storage.values.has(V7_KEY), false)
  assert.equal(storage.values.has(V6_KEY), false)
  assert.equal(storage.removals.includes(V7_KEY), true)
  assert.equal(storage.removals.includes(V6_KEY), true)
})
