import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createServer } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { chromium } from 'playwright'

// Exercise production components and the shared lifecycle without real accounts.
const fixture = `
import React, { useState, useCallback } from 'react'
import { createRoot } from 'react-dom/client'
import { TalkCustomFeedWidgetLibrary } from '/src/components/talk-mode/widgets/custom-feed-widget-library.tsx'
import { TALK_CUSTOM_WIDGET_TEMPLATES } from '/src/components/talk-mode/widgets/custom-feed-widget-templates.ts'
import { useComposioConnectionActions } from '/src/components/talk-mode/use-composio-connection-actions.ts'
import { buildConnectedComposioToolGroups } from '/src/components/talk-mode/integration-picker-model.ts'
import { getTalkThemeStyle } from '/src/components/talk-mode/theme.ts'
import { getTalkPrototypePalette, TALK_PROTOTYPE_PALETTE_CSS_VARIABLES } from '/src/components/talk-mode/palette-model.ts'
const themeStyle = { ...getTalkThemeStyle('original'), ...Object.fromEntries(Object.entries(getTalkPrototypePalette('dark')).map(([key, value]) => [TALK_PROTOTYPE_PALETTE_CSS_VARIABLES[key], value])) }
import '/src/index.css'
const analytics = TALK_CUSTOM_WIDGET_TEMPLATES.find(t => t.connections[0].name === 'Google Analytics')
const shopify = TALK_CUSTOM_WIDGET_TEMPLATES.find(t => t.connections[0].name === 'Shopify')
TALK_CUSTOM_WIDGET_TEMPLATES.push({ ...analytics, id: 'multi-tool-fixture', name: 'Traffic and sales', connections: [...analytics.connections, ...shopify.connections] })
window.testState = { starts: [], copies: [], reads: [], syncs: 0, browses: 0, selected: null, statuses: {}, failStart: false, failSync: false }
window.marble = {
  connectComposioIntegration: async slug => {
    window.testState.starts.push(slug)
    if (window.testState.failStart) throw new Error('Setup could not start. Please try again.')
  },
  copyComposioConnectionLink: async slug => { window.testState.copies.push(slug); return { createdNewLink: false } },
  readComposioConnectionState: async slug => { window.testState.reads.push(slug); return { toolkitSlug: slug, connectionStatus: window.testState.statuses[slug] || 'not_connected' } },
  syncManagedComposioSession: async () => { window.testState.syncs++; if (window.testState.failSync) throw new Error('Session sync failed') },
  disconnectComposioIntegration: async () => {},
}
function Harness() {
  const [connections, setConnections] = useState([])
  const [open, setOpen] = useState(true)
  const [view, setView] = useState('browse')
  window.openLibrary = () => setOpen(true)
  window.closeLibrary = () => setOpen(false)
  const started = useCallback(() => {}, [])
  const actions = useComposioConnectionActions({ configured: true, syncError: '', connections, connectionsReady: true, onConnectionsChange: setConnections, onConnectionStarted: started })
  window.currentActions = actions
  window.testState.connections = connections
  const availableConnections = buildConnectedComposioToolGroups(connections)
  const multi = TALK_CUSTOM_WIDGET_TEMPLATES.at(-1)
  const recommendations = [{ ...multi, templateId: null, sources: multi.connections.map(c => ({ kind: 'composio', toolkitSlug: c.id.slice('composio_toolkit_'.length) })) }]
  return React.createElement('div', { style: themeStyle }, open ? React.createElement(TalkCustomFeedWidgetLibrary, {
    view, onViewChange: setView, recommendationTurns: [], recommendations, recommendationBusy: false,
    availableConnections, connectionActions: actions, onRecommendationSubmit: () => {}, onRecommendationStop: () => {},
    recommendationStopBusy: false, appearanceMode: 'dark', workspaceFiles: [],
    onSelectTemplate: (template, ids) => { window.testState.selected = { id: template.id, ids } },
    onSelectRecommendation: (recommendation, ids) => { window.testState.selected = { id: recommendation.id, ids } },
    onCreateBlank: () => {}, onBrowseConnections: () => { window.testState.browses++ }, onDismiss: () => setOpen(false),
  }) : null)
}
createRoot(document.getElementById('root')).render(React.createElement(React.StrictMode, null, React.createElement(Harness)))
`
const server = await createServer({
  configFile: false, envFile: false, root: new URL('../..', import.meta.url).pathname,
  plugins: [tailwindcss(), { name: 'widget-connection-fixture',
    resolveId(id) { if (id === '/widget-fixture.js') return id },
    load(id) { if (id === '/widget-fixture.js') return fixture },
    configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (req.url === '/widget-fixture') { res.setHeader('Content-Type', 'text/html'); res.end('<html><body><div id="root"></div><script type="module" src="/widget-fixture.js"></script></body></html>'); return }
      next()
    })
  } }],
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null }, logLevel: 'error',
})
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', error => { errors.push(error.message); console.error(error.message) })
const url = server.resolvedUrls.local[0] + 'widget-fixture'
const waitFor = async (fn) => page.waitForFunction(fn)
try {
  await page.goto(url)
  const search = page.getByRole('textbox', { name: 'Search widgets or sources' })
  await search.fill('pageviews')
  // Match by visible name so changing the catalog ID does not weaken the scenario.
  const singleCard = page.locator('[data-testid="talk-custom-widget-template"]').filter({ hasText: 'Daily pageviews' }).first()
  await singleCard.getByRole('button', { name: 'Connect Google Analytics', exact: true }).click()
  await singleCard.getByRole('button', { name: 'Copy Google Analytics setup link' }).waitFor()
  assert.equal(await page.locator('[role="dialog"]').count(), 1)
  assert.equal(await page.evaluate(() => window.testState.browses), 0)
  await singleCard.getByRole('button', { name: 'Copy Google Analytics setup link' }).click()
  await singleCard.getByText('Link copied', { exact: true }).waitFor()
  await singleCard.getByRole('button', { name: 'Open Google Analytics setup' }).click()
  await waitFor(() => window.testState.starts.length === 2)
  assert.deepEqual(await page.evaluate(() => window.testState.copies), ['google_analytics'])

  await search.fill('Traffic and sales')
  const multi = page.locator('[data-template-id="multi-tool-fixture"]')
  assert.equal(await multi.locator('[data-widget-connection]').count(), 2)
  assert.equal(await multi.getByRole('button', { name: 'Use template' }).count(), 0)
  await multi.getByRole('button', { name: 'Connect Shopify', exact: true }).click()
  await multi.getByRole('button', { name: 'Copy Shopify setup link' }).waitFor()
  await mkdir('/tmp/marble-widget-connections', { recursive: true })
  await page.screenshot({ path: '/tmp/marble-widget-connections/pending.png' })
  await page.clock.install()
  await page.clock.runFor(5100)
  await waitFor(() => window.testState.reads.includes('shopify'))
  assert.equal(await multi.getByRole('button', { name: 'Use template' }).count(), 0)

  // A provider success cannot enable a widget until session synchronization succeeds.
  await page.evaluate(() => { window.testState.statuses.google_analytics = 'connected'; window.testState.failSync = true })
  await page.clock.runFor(5100)
  await page.getByRole('alert').filter({ hasText: 'Session sync failed' }).waitFor()
  assert.equal(await multi.getByText('Google Analytics ready', { exact: true }).count(), 0)
  await page.evaluate(() => { window.testState.failSync = false })
  await page.clock.runFor(5100)
  await multi.getByText('Google Analytics ready', { exact: true }).waitFor()
  assert.equal(await multi.getByRole('button', { name: 'Use template' }).count(), 0)

  await page.getByRole('button', { name: 'Close widget library' }).click()
  await page.evaluate(() => { window.testState.statuses.shopify = 'connected' })
  await page.clock.runFor(5100)
  await waitFor(() => window.testState.connections.filter(c => c.connectionStatus === 'connected').length === 2)
  await page.evaluate(() => window.openLibrary())
  await search.fill('Traffic and sales')
  await multi.getByRole('button', { name: 'Use template' }).click()
  assert.deepEqual(await page.evaluate(() => window.testState.selected.ids), ['composio_toolkit_google_analytics', 'composio_toolkit_shopify'])
  await page.screenshot({ path: '/tmp/marble-widget-connections/ready.png' })
  await page.getByRole('button', { name: 'recommended', exact: true }).click()
  await page.getByRole('button', { name: 'Customize', exact: true }).click()
  assert.deepEqual(await page.evaluate(() => window.testState.selected.ids), ['composio_toolkit_google_analytics', 'composio_toolkit_shopify'])

  // Start errors leave the card available for retry, and late results cannot restore signed-out state.
  await page.goto(url)
  await search.fill('Traffic and sales')
  await page.evaluate(() => { window.testState.failStart = true })
  await multi.getByRole('button', { name: 'Connect Shopify', exact: true }).click()
  await page.getByRole('alert').filter({ hasText: 'Setup could not start' }).waitFor()
  assert.deepEqual(errors, [])
  await page.goto(url)
  await search.fill('Traffic and sales')
  await multi.getByRole('button', { name: 'Connect Google Analytics', exact: true }).click()
  await multi.getByRole('button', { name: 'Copy Google Analytics setup link' }).waitFor()
  await page.clock.fastForward(601000)
  await multi.getByText('Google Analytics connection expired', { exact: true }).waitFor()
  assert.equal(await page.getByRole('alert').count(), 0)
  assert.equal(await multi.getByRole('button', { name: 'Copy Google Analytics setup link' }).count(), 0)
  await multi.getByRole('button', { name: 'Connect Google Analytics', exact: true }).click()
  await multi.getByRole('button', { name: 'Copy Google Analytics setup link' }).waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS: inline setup, copy, reopen, multiple requirements, sync failure/retry, completion while closed, recommendation selection, start error, and timeout/retry.')
} catch (error) {
  console.error('UI state:', await page.locator('body').innerText())
  throw error
} finally {
  await browser.close()
  await server.close()
}
