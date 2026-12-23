import assert from 'node:assert/strict'
import { test } from 'node:test'

import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createTestViteServer } from './vite-server.mjs'

const server = await createTestViteServer()
const { CustomWidgetSamplePreview } = await server.ssrLoadModule(
  '/src/components/talk-mode/widgets/custom-widget-sample-preview.tsx',
)
const { CustomWidgetRecommendationGrid } = await server.ssrLoadModule(
  '/src/components/talk-mode/widgets/custom-widget-recommendations.tsx',
)
const { TALK_CUSTOM_WIDGET_TEMPLATES } = await server.ssrLoadModule(
  '/src/components/talk-mode/widgets/custom-feed-widget-templates.ts',
)

test('every catalog example renders through the shared board result content', () => {
  for (const template of TALK_CUSTOM_WIDGET_TEMPLATES) {
    const markup = renderToStaticMarkup(
      React.createElement(CustomWidgetSamplePreview, {
        name: template.name,
        result: template.sampleResult,
        layout: template.layout,
        sourceIconUrl: template.connections[0].iconUrl,
      }),
    )

    assert.match(markup, /data-testid="custom-widget-sample-preview"/)
    assert.ok(markup.includes(`${template.name} preview`))
  }
})

test('sample previews show the connector logo once in the title bar', () => {
  const template = TALK_CUSTOM_WIDGET_TEMPLATES.find(
    (candidate) => candidate.id === 'reddit-discussions',
  )
  assert.ok(template)

  const markup = renderToStaticMarkup(
    React.createElement(CustomWidgetSamplePreview, {
      name: template.name,
      result: template.sampleResult,
      layout: template.layout,
      sourceIconUrl: template.connections[0].iconUrl,
    }),
  )

  assert.equal(markup.match(/<img /g)?.length ?? 0, 1)
  assert.ok(markup.includes(template.connections[0].iconUrl))
  assert.doesNotMatch(markup, /lucide-grip-horizontal/)
})

test('Feed samples render the same metrics as the board result content', () => {
  const template = TALK_CUSTOM_WIDGET_TEMPLATES.find(
    (candidate) => candidate.id === 'youtube-top-videos',
  )
  assert.ok(template)

  const resultWithLink = {
    ...template.sampleResult,
    items: template.sampleResult.items.map((item, itemIndex) =>
      itemIndex === 0 ? { ...item, url: 'https://example.com/video' } : item,
    ),
  }
  const markup = renderToStaticMarkup(
    React.createElement(CustomWidgetSamplePreview, {
      name: template.name,
      result: resultWithLink,
      layout: template.layout,
      sourceIconUrl: template.connections[0].iconUrl,
    }),
  )

  assert.match(markup, /The workflow that saved us ten hours/)
  assert.match(markup, /title="Views"/)
  assert.match(markup, /86\.4K/)
  assert.match(markup, /title="Likes"/)
  assert.match(markup, /5\.4K/)
  assert.match(markup, /title="Comments"/)
  assert.match(markup, /312/)
  assert.doesNotMatch(markup, /Updated/)
  assert.doesNotMatch(markup, /Open .* in the browser/)
})

test('Recommended previews use the reviewed template layout', () => {
  const template = TALK_CUSTOM_WIDGET_TEMPLATES.find(
    (candidate) => candidate.id === 'upcoming-schedule',
  )
  assert.ok(template)

  const originalLayout = template.layout
  template.layout = 'calendar-itinerary'
  try {
    const markup = renderToStaticMarkup(
      React.createElement(CustomWidgetRecommendationGrid, {
        recommendations: [
          {
            id: template.id,
            templateId: template.id,
            name: template.name,
            description: template.description,
            instructions: template.instructions,
            display: template.display,
            sources: [{
              kind: 'connection',
              connectionId: template.connections[0].id,
            }],
            sampleResult: template.sampleResult,
          },
        ],
        availableConnections: [
          {
            id: template.connections[0].id,
            name: template.connections[0].name,
            iconUrl: template.connections[0].iconUrl,
          },
        ],
        busy: false,
        onSelect: () => {},
        onBrowseConnections: () => {},
        connectionActions: { connections: [], connectionsReady: true, configured: true, busyToolkitSlugs: new Set() },
      }),
    )

    assert.match(markup, /min-h-\[88px\] flex-col/)
    assert.doesNotMatch(markup, /grid-cols-\[76px_minmax\(0,1fr\)\]/)
  } finally {
    template.layout = originalLayout
  }
})


test('builder chart samples retain shapes and labels without invented readouts', () => {
  for (const display of ['line-charts', 'bar-chart']) {
    const template = TALK_CUSTOM_WIDGET_TEMPLATES.find(candidate => candidate.display === display)
    const markup = renderToStaticMarkup(React.createElement(CustomWidgetSamplePreview, {
      name: template.name, result: template.sampleResult, layout: template.layout,
      sourceIconUrl: null, showValues: false,
    }))
    assert.match(markup, /custom-metric-label/)
    assert.match(markup, display === 'line-charts' ? /<polyline/ : /custom-metric-bar-track/)
    assert.doesNotMatch(markup, /class="custom-metric-(total|period|comparison|point-date)"/)
    const series = display === 'line-charts' ? template.sampleResult.series[0] : template.sampleResult.series
    assert.ok(!markup.includes(series.periodLabel))
    for (const point of series.points) assert.ok(!markup.includes(point.date))
    assert.match(markup, /--talk-widget-chart-line:#acdbc8/)
  }
})

test('library samples continue to show numbers and use the widget palette', () => {
  const template = TALK_CUSTOM_WIDGET_TEMPLATES.find(candidate => candidate.display === 'line-charts')
  const markup = renderToStaticMarkup(React.createElement(CustomWidgetSamplePreview, {
    name: template.name, result: template.sampleResult, sourceIconUrl: null,
  }))
  assert.match(markup, /class="custom-metric-total"/)
  assert.match(markup, /class="custom-metric-period"/)
  assert.match(markup, /--talk-widget-chart-line:#acdbc8/)
})

test('only a recommendation handoff shows the selected sample in the builder', async () => {
  const { TalkCustomFeedWidgetWorkshop } = await server.ssrLoadModule(
    '/src/components/talk-mode/widgets/custom-feed-widget-workshop.tsx',
  )
  const template = TALK_CUSTOM_WIDGET_TEMPLATES.find(candidate => candidate.display === 'line-charts')
  const draft = {
    id: 'draft', templateId: null, name: template.name,
    instructions: template.instructions, connectionIds: ['analytics'],
    display: template.display, layout: template.layout,
  }
  const props = {
    mode: 'create', draft, appearanceMode: 'dark', availableConnections: [],
    connectionActions: { connections: [], connectionsReady: true, configured: true, busyToolkitSlugs: new Set() },
    workspaceFiles: [], previewedConfig: null,
    previewResult: null, savedConfig: null, savedResult: null,
    previewing: false, error: '', onChange() {}, onPreview() {},
    onSave() {}, onBack: null, onCancel() {},
  }
  const browseMarkup = renderToStaticMarkup(React.createElement(TalkCustomFeedWidgetWorkshop, props))
  assert.doesNotMatch(browseMarkup, /data-testid="custom-widget-sample-preview"/)
  assert.match(browseMarkup, /This template is ready to shape/)

  const recommendedMarkup = renderToStaticMarkup(React.createElement(TalkCustomFeedWidgetWorkshop, {
    ...props,
    recommendationHandoff: {
      recommendation: { sampleResult: template.sampleResult }, conversation: [],
    },
  }))
  assert.match(recommendedMarkup, /data-testid="custom-widget-sample-preview"/)
  assert.match(recommendedMarkup, /Example preview/)
  assert.doesNotMatch(recommendedMarkup, /class="custom-metric-total"/)
  assert.match(recommendedMarkup, /<polyline/)
  assert.match(recommendedMarkup, /<button[^>]*disabled=""[^>]*>Add to board<\/button>/)
})


test('a discovered app outside the bundled catalog renders a direct Connect action', () => {
  const recommendation = {
    id: 'invoices', templateId: null, name: 'Outstanding invoices', description: 'Invoices to follow up.',
    instructions: 'List outstanding invoices.', display: 'feed',
    sources: [{ kind: 'composio', toolkitSlug: 'new_invoice_app' }],
    integrations: [{ toolkitSlug: 'new_invoice_app', name: 'New Invoice App', description: 'Invoices', logoUrl: 'https://example.com/logo.png', auth: { type: 'credentials', scheme: 'API_KEY' } }],
    sampleResult: { display: 'feed', updatedAt: '2026-09-10T12:00:00Z', items: [] },
  }
  const render = (availableConnections, busy = false, configured = true) => renderToStaticMarkup(React.createElement(CustomWidgetRecommendationGrid, {
    recommendations: [recommendation], availableConnections, busy, onSelect() {},
    onBrowseConnections() {},
    connectionActions: { connections: [], connectionsReady: true, configured, busyToolkitSlugs: new Set() },
  }))
  const noKey = render([], false, false)
  assert.doesNotMatch(noKey, /aria-label="Connect New Invoice App"/)
  assert.match(noKey, /Composio key in Settings/)
  const disconnected = render([])
  assert.match(disconnected, /Connect New Invoice App/)
  assert.match(disconnected, /API key required/)
  assert.doesNotMatch(disconnected, /unavailable/)
  const connected = render([{ id: 'composio_toolkit_new_invoice_app', name: 'New Invoice App', iconUrl: 'https://example.com/logo.png', tools: [] }])
  assert.match(connected, /Customize/)
  assert.doesNotMatch(connected, /Finish connecting in your browser/)
  const connectedWhileBusy = render([{ id: 'composio_toolkit_new_invoice_app', name: 'New Invoice App', iconUrl: 'https://example.com/logo.png', tools: [] }], true)
  assert.match(connectedWhileBusy, /<button type="button"[^>]*>Customize<\/button>/)
  assert.doesNotMatch(connectedWhileBusy, /<button[^>]*disabled=""[^>]*>Customize<\/button>/)
})

test('connection sync resolves newly discovered apps missing from the snapshot', async () => {
  const { getComposioIntegrationsFromConnectionStates } = await server.ssrLoadModule('/src/components/talk-mode/composio-static-catalog.ts')
  const calls = []
  const detail = { toolkitSlug: 'new_invoice_app', name: 'New Invoice App', description: 'Invoices', logoUrl: 'https://example.com/logo.png' }
  const connections = await getComposioIntegrationsFromConnectionStates([
    { toolkitSlug: 'gmail', connectionStatus: 'connected' },
    { toolkitSlug: 'new_invoice_app', connectionStatus: 'connected' },
  ], async (slug) => { calls.push(slug); return detail })
  assert.deepEqual(calls, ['new_invoice_app'])
  assert.deepEqual(connections.find((connection) => connection.toolkitSlug === 'new_invoice_app'), { ...detail, connectionStatus: 'connected' })
})
