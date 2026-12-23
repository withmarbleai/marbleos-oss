import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import tailwindcss from '@tailwindcss/vite'
import { createServer } from 'vite'

const outputDir = '/tmp/marble-widget-builder-chat-connections'
const fixture = `
import React, { useCallback, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { TalkCustomFeedWidgetWorkshop } from '/src/components/talk-mode/widgets/custom-feed-widget-workshop.tsx'
import { STATIC_COMPOSIO_CATEGORY_CATALOG } from '/src/components/talk-mode/composio-static-catalog.ts'
import { buildConnectedComposioToolGroups } from '/src/components/talk-mode/integration-picker-model.ts'
import { getTalkPrototypePalette, TALK_PROTOTYPE_PALETTE_CSS_VARIABLES } from '/src/components/talk-mode/palette-model.ts'
import { getTalkThemeStyle } from '/src/components/talk-mode/theme.ts'
import { useComposioConnectionActions } from '/src/components/talk-mode/use-composio-connection-actions.ts'
import '/src/index.css'

const themeStyle = {
  ...getTalkThemeStyle('original'),
  ...Object.fromEntries(Object.entries(getTalkPrototypePalette('dark')).map(
    ([key, value]) => [TALK_PROTOTYPE_PALETTE_CSS_VARIABLES[key], value],
  )),
}
const shopify = {
  ...STATIC_COMPOSIO_CATEGORY_CATALOG.integrations.shopify,
  auth: { type: 'managed' },
}
const credentialApp = {
  toolkitSlug: 'long_credentials_app',
  name: 'Customer Revenue Reconciliation Workspace',
  description: 'Matches customer invoices, subscription payments, and unresolved revenue records across the current reporting period.',
  logoUrl: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/postgresql/postgresql-original.svg',
  auth: { type: 'credentials', scheme: 'API_KEY' },
}
const lateApp = {
  toolkitSlug: 'late_app',
  name: 'Late App',
  description: 'This request belongs to an obsolete builder run.',
  logoUrl: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/github/github-original.svg',
  auth: { type: 'managed' },
}
const nextTurnApp = {
  ...STATIC_COMPOSIO_CATEGORY_CATALOG.integrations.hubspot,
  auth: { type: 'managed' },
}

let toolListener = null
window.testState = {
  starts: [], copies: [], reads: [], syncs: 0,
  runs: [], toolResponses: [], finishes: {}, statuses: {},
  failStartSlug: null, failSync: false,
}
window.emitTool = (runId, tool, argumentsValue, requestId) => toolListener({
  requestId,
  runId,
  tool,
  arguments: argumentsValue,
})
window.emitOffer = (runId, integration, requestId) => window.emitTool(
  runId,
  'offer_widget_connection',
  { integration },
  requestId,
)
window.finishRun = (runId) => window.testState.finishes[runId]()
window.fixtureApps = { shopify, credentialApp, lateApp, nextTurnApp }
window.marble = {
  onCodexEvent: () => () => {},
  onTalkCustomWidgetToolCall: (listener) => {
    toolListener = listener
    return () => { if (toolListener === listener) toolListener = null }
  },
  runTalkCustomWidgetBuilderTurn: (input) => {
    window.testState.runs.push(input)
    return new Promise((resolve) => {
      window.testState.finishes[input.runId] = () => resolve({
        runId: input.runId,
        threadId: 'builder-thread',
        assistantMessage: '',
      })
    })
  },
  respondTalkCustomWidgetToolCall: async (response) => {
    window.testState.toolResponses.push(response)
  },
  connectComposioIntegration: async (slug) => {
    window.testState.starts.push(slug)
    if (window.testState.failStartSlug === slug) {
      throw new Error('Setup could not start. Please try again.')
    }
  },
  copyComposioConnectionLink: async (slug) => {
    window.testState.copies.push(slug)
    return { createdNewLink: false }
  },
  readComposioConnectionState: async (slug) => {
    window.testState.reads.push(slug)
    return {
      toolkitSlug: slug,
      connectionStatus: window.testState.statuses[slug] ?? 'connecting',
    }
  },
  syncManagedComposioSession: async () => {
    window.testState.syncs += 1
    if (window.testState.failSync) throw new Error('Session sync failed')
  },
  disconnectComposioIntegration: async () => {},
  releaseTalkCustomWidgetBuilderThread: async () => {},
  stopCodexRun: async () => {},
}

function Harness() {
  const [draft, setDraft] = useState({
    id: 'example',
    templateId: null,
    name: 'Traffic and sales',
    instructions: 'Compare website visits with Shopify sales each day.',
    connectionIds: [],
    display: 'numbers',
    layout: 'numbers-highlight',
  })
  const [connections, setConnections] = useState([])
  const connectionStarted = useCallback(() => {}, [])
  const actions = useComposioConnectionActions({
    configured: true,
    syncError: '',
    connections,
    connectionsReady: true,
    onConnectionsChange: setConnections,
    onConnectionStarted: connectionStarted,
  })
  window.testState.draft = { ...draft, connectionIds: [...draft.connectionIds] }
  window.testState.connections = connections
  const availableConnections = buildConnectedComposioToolGroups(connections)

  return React.createElement(
    'div',
    { style: { ...themeStyle, minHeight: '100vh', background: '#35434f' } },
    React.createElement(TalkCustomFeedWidgetWorkshop, {
      mode: 'create',
      draft,
      appearanceMode: 'dark',
      availableConnections,
      connectionActions: actions,
      workspaceFiles: [],
      previewedConfig: null,
      previewResult: null,
      savedConfig: null,
      savedResult: null,
      previewing: false,
      error: '',
      onChange: setDraft,
      onPreview: async () => ({ result: null, assistantMessage: '' }),
      onSave: () => {},
      onBack: null,
      onCancel: () => {},
    }),
  )
}

createRoot(document.getElementById('root')).render(React.createElement(Harness))
`

const server = await createServer({
  configFile: false,
  envFile: false,
  root: new URL('../..', import.meta.url).pathname,
  plugins: [
    tailwindcss(),
    {
      name: 'widget-builder-chat-connection-fixture',
      enforce: 'pre',
      resolveId(id) {
        if (id === '/widget-builder-chat-connection-fixture.js') return id
      },
      load(id) {
        if (id === '/widget-builder-chat-connection-fixture.js') return fixture
      },
      configureServer(viteServer) {
        viteServer.middlewares.use((request, response, next) => {
          if (request.url !== '/widget-builder-chat-connection-fixture') {
            next()
            return
          }
          response.setHeader('Content-Type', 'text/html')
          response.end('<html><head><link rel="icon" href="data:,"></head><body style="margin:0"><div id="root"></div><script type="module" src="/widget-builder-chat-connection-fixture.js"></script></body></html>')
        })
      },
    },
  ],
  server: { host: '127.0.0.1', port: 0 },
  logLevel: 'error',
})

await mkdir(outputDir, { recursive: true })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({
  viewport: { width: 1440, height: 1040 },
  deviceScaleFactor: 1,
})
page.setDefaultTimeout(15_000)
const pageErrors = []
page.on('pageerror', (error) => pageErrors.push(error.message))
page.on('console', (message) => {
  if (message.type() === 'error') pageErrors.push(message.text())
})

const waitFor = (callback) => page.waitForFunction(callback)
const connectionCard = (slug) => page.locator(
  `[data-widget-chat-connection="${slug}"]`,
)

try {
  await page.goto(
    server.resolvedUrls.local[0] + 'widget-builder-chat-connection-fixture',
  )
  await page.clock.install()

  await page.locator('#talk-custom-widget-input').fill(
    'Add Shopify and the revenue workspace.',
  )
  await page.getByRole('button', {
    name: 'Send widget builder message',
  }).click()
  await waitFor(() => window.testState.runs.length === 1)
  const firstRunId = await page.evaluate(() => window.testState.runs[0].runId)
  await page.evaluate((runId) => {
    window.emitOffer(runId, window.fixtureApps.shopify, 'shopify-offer')
    window.emitOffer(runId, window.fixtureApps.credentialApp, 'credential-offer')
    window.emitOffer(runId, window.fixtureApps.shopify, 'shopify-duplicate')
  }, firstRunId)
  await waitFor(() => window.testState.toolResponses.length === 3)

  assert.equal(await page.locator('[data-widget-chat-connection]').count(), 2)
  assert.equal(await connectionCard('shopify').count(), 1)
  assert.match(
    await connectionCard('long_credentials_app').innerText(),
    /Requires an API key\./,
  )
  const rightConnections = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Connections', exact: true }),
  }).last()
  assert.equal(await rightConnections.locator('[data-widget-chat-connection]').count(), 0)
  await waitFor(() => Array.from(document.querySelectorAll(
    '[data-widget-chat-connection] img',
  )).every((image) => image.complete && image.naturalWidth > 0))
  await page.screenshot({ path: `${outputDir}/before-connect.png` })

  await page.evaluate((runId) => window.finishRun(runId), firstRunId)
  await page.getByRole('button', {
    name: 'Send widget builder message',
  }).waitFor({ state: 'visible' })

  await connectionCard('shopify').getByRole('button', {
    name: 'Connect Shopify',
    exact: true,
  }).click()
  await connectionCard('shopify').getByRole('button', {
    name: 'Copy Shopify setup link',
  }).waitFor()
  assert.deepEqual(await page.evaluate(() => window.testState.starts), ['shopify'])
  assert.equal(
    await connectionCard('shopify').getByRole('button', {
      name: 'Open Shopify setup',
    }).count(),
    1,
  )
  await page.screenshot({ path: `${outputDir}/pending.png` })

  await connectionCard('shopify').getByRole('button', {
    name: 'Copy Shopify setup link',
  }).click()
  await connectionCard('shopify').getByText('Link copied', { exact: true }).waitFor()
  await connectionCard('shopify').getByRole('button', {
    name: 'Open Shopify setup',
  }).click()
  assert.deepEqual(
    await page.evaluate(() => window.testState.copies),
    ['shopify'],
  )
  assert.deepEqual(
    await page.evaluate(() => window.testState.starts),
    ['shopify', 'shopify'],
  )

  await page.evaluate(() => {
    window.testState.statuses.shopify = 'connected'
  })
  await page.clock.runFor(5_100)
  await connectionCard('shopify').getByText(
    'Connected',
    { exact: true },
  ).waitFor()
  assert.equal(
    await connectionCard('shopify').getByRole('button', {
      name: 'Disconnect Shopify',
    }).count(),
    0,
  )
  assert.equal(await page.evaluate(() => window.testState.syncs), 1)
  assert.equal(await page.evaluate(() => window.testState.runs.length), 1)
  assert.deepEqual(
    await page.evaluate(() => window.testState.draft.connectionIds),
    [],
  )
  await page.screenshot({ path: `${outputDir}/connected.png` })

  await page.locator('#talk-custom-widget-input').fill(
    'Shopify is connected now. Use it, and add HubSpot too.',
  )
  await page.getByRole('button', {
    name: 'Send widget builder message',
  }).click()
  await waitFor(() => window.testState.runs.length === 2)
  const secondRunId = await page.evaluate(() => window.testState.runs[1].runId)
  const responsesBeforeLateOffer = await page.evaluate(
    () => window.testState.toolResponses.length,
  )
  await page.evaluate((runId) => {
    window.emitOffer(runId, window.fixtureApps.lateApp, 'late-offer')
  }, firstRunId)
  await page.clock.runFor(1)
  assert.equal(await connectionCard('late_app').count(), 0)
  assert.equal(
    await page.evaluate(() => window.testState.toolResponses.length),
    responsesBeforeLateOffer,
  )

  await page.evaluate((runId) => {
    window.emitTool(runId, 'get_active_widget', {}, 'connections-after-auth')
  }, secondRunId)
  await waitFor(() => window.testState.toolResponses.some(
    (response) => response.requestId === 'connections-after-auth',
  ))
  const activeWidgetAfterAuth = await page.evaluate(() => {
    const response = window.testState.toolResponses.find(
      (candidate) => candidate.requestId === 'connections-after-auth',
    )
    return JSON.parse(response.contentItems[0].text)
  })
  assert.deepEqual(
    activeWidgetAfterAuth.availableConnections.map(({ description, ...connection }) => {
      assert.ok(description.length > 0, 'Connected apps include capability descriptions')
      return connection
    }),
    [{
      id: 'composio_toolkit_shopify',
      name: 'Shopify',
      mcpServerName: null,
    }],
  )
  assert.deepEqual(activeWidgetAfterAuth.widget.connectionIds, [])
  assert.deepEqual(
    await page.evaluate(() => window.testState.draft.connectionIds),
    [],
  )

  await page.evaluate(({ runId, widget }) => {
    window.emitTool(runId, 'replace_active_widget', {
      widget: {
        ...widget,
        connectionIds: ['composio_toolkit_shopify'],
      },
    }, 'select-shopify')
  }, { runId: secondRunId, widget: activeWidgetAfterAuth.widget })
  const selected = await page.waitForFunction(() => window.testState.toolResponses.find(
    (response) => response.requestId === 'select-shopify',
  ))
  const result = await selected.jsonValue()
  assert.equal(result.success, true, result.contentItems[0].text)
  // The tool acknowledges onChange before React commits the draft.
  await waitFor(() => window.testState.draft.connectionIds.includes('composio_toolkit_shopify'))
  assert.deepEqual(
    await page.evaluate(() => window.testState.draft.connectionIds),
    ['composio_toolkit_shopify'],
  )

  await page.evaluate((runId) => {
    window.emitOffer(runId, window.fixtureApps.nextTurnApp, 'hubspot-offer')
  }, secondRunId)
  await waitFor(() => window.testState.toolResponses.some(
    (response) => response.requestId === 'hubspot-offer',
  ))
  const turns = page.locator('[data-widget-builder-turn]')
  assert.equal(await turns.count(), 2)
  assert.equal(await turns.nth(0).locator('[data-widget-chat-connection]').count(), 2)
  assert.equal(await turns.nth(1).locator('[data-widget-chat-connection]').count(), 1)
  assert.equal(await connectionCard('shopify').count(), 1)

  await page.evaluate(() => {
    window.testState.failStartSlug = 'hubspot'
  })
  await connectionCard('hubspot').getByRole('button', {
    name: 'Connect HubSpot',
    exact: true,
  }).click()
  await page.getByRole('alert').filter({
    hasText: 'Setup could not start. Please try again.',
  }).waitFor()
  assert.equal(
    await connectionCard('hubspot').getByRole('button', {
      name: 'Connect HubSpot',
      exact: true,
    }).count(),
    1,
  )

  await page.evaluate(() => {
    window.testState.failStartSlug = null
  })
  await connectionCard('hubspot').getByRole('button', {
    name: 'Connect HubSpot',
    exact: true,
  }).click()
  await connectionCard('hubspot').getByRole('button', {
    name: 'Open HubSpot setup',
  }).waitFor()
  await page.evaluate(() => {
    window.testState.statuses.hubspot = 'connected'
    window.testState.failSync = true
  })
  await page.clock.runFor(5_100)
  await page.getByRole('alert').filter({ hasText: 'Session sync failed' }).waitFor()
  assert.equal(
    await connectionCard('hubspot').getByRole('button', {
      name: 'Open HubSpot setup',
    }).count(),
    1,
  )
  await page.evaluate(() => {
    window.testState.failSync = false
  })
  await page.clock.runFor(5_100)
  await connectionCard('hubspot').getByText(
    'Connected',
    { exact: true },
  ).waitFor()
  assert.equal(await page.evaluate(() => window.testState.runs.length), 2)

  await page.setViewportSize({ width: 900, height: 820 })
  const longCard = connectionCard('long_credentials_app')
  await longCard.scrollIntoViewIfNeeded()
  assert.equal(
    await longCard.evaluate((element) => element.scrollWidth <= element.clientWidth),
    true,
  )
  const longCardBox = await longCard.boundingBox()
  assert.ok(longCardBox)
  assert.ok(longCardBox.x >= 0)
  assert.ok(longCardBox.x + longCardBox.width <= 900)
  await page.screenshot({ path: `${outputDir}/narrow.png` })

  await page.evaluate((runId) => window.finishRun(runId), secondRunId)
  assert.deepEqual(pageErrors, [])
  console.log(
    'PASS: turn placement, shared setup actions, next-turn live connection context, model-driven draft update, no automatic turn, retry, obsolete-run guard, and narrow layout.',
  )
} catch (error) {
  console.error('UI state:', await page.locator('body').innerText())
  console.error('Page errors:', pageErrors)
  throw error
} finally {
  await browser.close()
  await server.close()
}
