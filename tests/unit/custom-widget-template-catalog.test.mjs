import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createTestViteServer } from './vite-server.mjs'

const server = await createTestViteServer()

const {
  TALK_CUSTOM_WIDGET_TEMPLATES,
  getTalkCustomWidgetTemplatesForConnection,
  searchTalkCustomWidgetTemplates,
} = await server.ssrLoadModule(
  '/src/components/talk-mode/widgets/custom-feed-widget-templates.ts',
)
const { isCustomWidgetLayoutForDisplay } = await server.ssrLoadModule(
  '/src/components/talk-mode/widgets/custom-widget-layouts.ts',
)

test('custom widget catalog entries have unique IDs and compatible layouts', () => {
  assert.equal(TALK_CUSTOM_WIDGET_TEMPLATES.length, 17)
  assert.equal(
    new Set(TALK_CUSTOM_WIDGET_TEMPLATES.map((template) => template.id)).size,
    TALK_CUSTOM_WIDGET_TEMPLATES.length,
  )

  for (const template of TALK_CUSTOM_WIDGET_TEMPLATES) {
    assert.equal(template.sampleResult.display, template.display)
    assert.equal(
      isCustomWidgetLayoutForDisplay(template.display, template.layout),
      true,
    )
    assert.ok(template.searchTerms.length > 0)
  }
})

test('each template source has exactly one featured widget', () => {
  const templatesByConnection = new Map()
  for (const template of TALK_CUSTOM_WIDGET_TEMPLATES) {
    for (const connection of template.connections) {
      const templates = templatesByConnection.get(connection.id) ?? []
      templates.push(template)
      templatesByConnection.set(connection.id, templates)
    }
  }

  for (const templates of templatesByConnection.values()) {
    assert.equal(templates.filter((template) => template.featured).length, 1)
  }
})

test('catalog search finds widgets by source and intended outcome', () => {
  const youtubeTemplates = searchTalkCustomWidgetTemplates('youtube')
  assert.deepEqual(
    youtubeTemplates.map((template) => template.id),
    [
      'youtube-channel-snapshot',
      'youtube-recent-uploads',
      'youtube-top-videos',
      'youtube-channel-activity',
    ],
  )

  assert.deepEqual(
    searchTalkCustomWidgetTemplates('youtube subscribers').map(
      (template) => template.id,
    ),
    ['youtube-channel-snapshot'],
  )
  assert.deepEqual(
    searchTalkCustomWidgetTemplates('attachments').map(
      (template) => template.id,
    ),
    ['recent-email-attachments'],
  )
})

test('source lookup returns every widget for a connection', () => {
  const youtubeTemplate = TALK_CUSTOM_WIDGET_TEMPLATES.find(
    (template) => template.id === 'youtube-channel-snapshot',
  )
  assert.ok(youtubeTemplate)

  assert.equal(
    getTalkCustomWidgetTemplatesForConnection(youtubeTemplate.connections[0].id)
      .length,
    4,
  )
})

test('multi-tool templates resolve alternatives independently and preserve all selections', async () => {
  const { resolveWidgetConnections } = await server.ssrLoadModule('/src/components/talk-mode/widgets/custom-widget-connection-model.ts')
  const { createTalkCustomFeedWidgetFromTemplate, createTalkCustomFeedWidgetFromRecommendation } = await server.ssrLoadModule('/src/components/talk-mode/widgets/custom-feed-widget-model.ts')
  const first = TALK_CUSTOM_WIDGET_TEMPLATES.find((template) => template.connections[0].name === 'Google Analytics')
  const second = TALK_CUSTOM_WIDGET_TEMPLATES.find((template) => template.connections[0].name === 'Shopify')
  const template = { ...first, id: 'multi-tool-test', connections: [...first.connections, ...second.connections] }
  const selected = template.connections.map((connection) => ({ id: connection.candidateIds.at(-1), name: connection.name }))
  const partial = resolveWidgetConnections(template.connections, selected.slice(0, 1))
  assert.equal(partial[0].connection.id, selected[0].id)
  assert.equal(partial[1].connection, undefined)
  const ids = resolveWidgetConnections(template.connections, selected).map((item) => item.connection.id)
  assert.deepEqual(createTalkCustomFeedWidgetFromTemplate(template, ids, 'id', { x: 0, y: 0 }, 'board').config.connectionIds, ids)
  assert.deepEqual(createTalkCustomFeedWidgetFromRecommendation(template, ids, 'id', { x: 0, y: 0 }, 'board').config.connectionIds, ids)
  TALK_CUSTOM_WIDGET_TEMPLATES.push(template)
  try {
    assert.ok(searchTalkCustomWidgetTemplates('google analytics shopify').includes(template))
    for (const connection of template.connections) {
      assert.ok(getTalkCustomWidgetTemplatesForConnection(connection.id).includes(template))
    }
  } finally {
    TALK_CUSTOM_WIDGET_TEMPLATES.pop()
  }
})
