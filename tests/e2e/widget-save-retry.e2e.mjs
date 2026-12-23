import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { CustomFeedWidgetInstanceSchema } from '../../electron/custom-feed-widget.mjs'

// Keep the real layer, card, save and question handlers. Replace only the
// conversational editor and Electron calls so completions are deterministic.
const fixture = `
import React, { useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { TalkCustomFeedWidgetsLayer } from '/src/components/talk-mode/widgets/custom-feed-widgets-layer.tsx'
import { TALK_CUSTOM_WIDGET_TEMPLATES } from '/src/components/talk-mode/widgets/custom-feed-widget-templates.ts'
const params = new URLSearchParams(location.search)
const display = params.get('display') || 'feed'
const template = TALK_CUSTOM_WIDGET_TEMPLATES.find(t => t.display === display)
const timestamp = '2026-09-10T12:00:00.000Z'
const feedItem = title => ({ source: 'Test', title, summary: 'Test record', url: null, publishedAt: null, metrics: [], actions: ['Inspect record', 'Summarize record'] })
const feed = { display: 'feed', updatedAt: timestamp, items: [feedItem('Alice'), feedItem('Bob')] }
const resultFor = display => display === 'feed' ? feed : { ...TALK_CUSTOM_WIDGET_TEMPLATES.find(t => t.display === display).sampleResult, updatedAt: timestamp }
window.saved = [{ boardId: 'board-default', minimized: false, position: { x: 0, y: 0 }, config: {
 id: 'test-widget', templateId: null, name: 'Records', instructions: 'Read records.', connectionIds: ['test'], display, layout: template.layout,
}, result: resultFor(display), refreshState: { intervalMinutes: 60, nextRefreshAt: '2099-01-01T00:00:00.000Z', pauseReason: null } }]
window.asks = []
window.marble = {
 loadTalkCustomWidgets: async () => ({ initialized: true, widgets: window.saved }),
 saveTalkCustomWidgets: async ({ widgets }) => { window.saved = widgets },
 onCodexEvent: () => () => {}, onTalkCustomWidgetToolCall: () => () => {},
 stopCodexRun: async () => {},
 refreshTalkCustomFeedWidget: async ({ display }) => {
  if (params.get('preview-outcome') === 'error') throw new Error('Connection unavailable')
  if (params.get('preview-outcome') === 'question') return { result: null, assistantMessage: 'Which website should this widget use?', cancelled: false }
  return { result: display === 'feed' ? {
  ...feed, updatedAt: params.has('same-time') ? timestamp : '2026-09-10T12:01:00.000Z', items: [...feed.items].reverse(),
 } : resultFor(display), cancelled: false }
 },
 askTalkCustomWidget: input => { window.asks.push(input); return new Promise((resolve, reject) => {
  window.finishQuestion = fail => fail ? reject(new Error('Question interrupted')) : resolve({ answer: 'Answer about Alice' })
 }) },
}
const noop = () => {}
const connections = [{ id: 'test', name: 'Test', tools: [], mcpServerName: 'test' }]
function Harness() {
 const boardRef = useRef(null)
 return React.createElement('div', { ref: boardRef, style: { width: 1200, height: 900 } }, React.createElement(TalkCustomFeedWidgetsLayer, {
  boardRef, workspaceRoot: '/fixture', workspaceFiles: [], appearanceMode: 'dark',
  activeBoardId: 'board-default', availableConnections: connections, connectionsReady: false, knownConnections: connections,
  interactive: true, hidden: false, active: true, surfaceStyle: {}, surfaceTransition: '', connectionActions: {},
  onActivate: noop, onEditorOpenChange: noop, onBrowseConnections: noop, onContinueAsTask: noop,
  onBoardTransferDragMove: noop, onBoardTransferDrop: noop, onBoardTransferCancel: noop, onBoardTransferComplete: noop,
 }))
}
createRoot(document.getElementById('root')).render(React.createElement(Harness))
`
const workshop = `
import React from 'react'
export function TalkCustomFeedWidgetWorkshop(props) {
 window.editor = props
 return React.createElement('button', { onClick: props.onSave }, 'Save fixture edits')
}
`
const server = await createServer({
  configFile: false, envFile: false, root: new URL('../..', import.meta.url).pathname,
  logLevel: 'error', server: { host: '127.0.0.1', port: 0 },
  plugins: [{
    name: 'widget-save-retry-fixture', enforce: 'pre',
    resolveId(id) {
      if (id === '/fixture.js') return id
      if (id === './custom-feed-widget-workshop') return '\0fixture-workshop'
    },
    load(id) {
      if (id === '/fixture.js') return fixture
      if (id === '\0fixture-workshop') return workshop
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/fixture?')) {
          res.setHeader('Content-Type', 'text/html')
          res.end('<html><body><div id="root"></div><script type="module" src="/fixture.js"></script></body></html>')
        } else next()
      })
    },
  }],
})
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } })
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', error => { errors.push(error.message); console.error(error.message) })
const url = server.resolvedUrls.local[0] + 'fixture?'
async function openMenu(action) {
  await page.getByRole('button', { name: 'Records options' }).click()
  await page.getByRole('menuitem', { name: action, exact: true }).click()
}
async function edit(patch) {
  await openMenu('Edit widget')
  await page.evaluate(patch => window.editor.onChange({ ...window.editor.draft, ...patch }), patch)
  await page.waitForFunction(patch => Object.entries(patch).every(([key, value]) => window.editor.draft[key] === value), patch)
}
async function save() {
  await page.getByRole('button', { name: 'Save fixture edits' }).click()
  const saved = await page.evaluate(() => window.saved[0])
  CustomFeedWidgetInstanceSchema.parse(saved)
  return saved
}
try {
  for (const [from, to, layout] of [
    ['feed', 'numbers', 'numbers-highlight'], ['numbers', 'calendar', 'calendar-days'],
    ['calendar', 'feed', 'feed-list'], ['numbers-grid', 'bar-chart', 'bar-chart'],
    ['bar-chart', 'line-charts', 'line-charts'],
  ]) {
    await page.goto(url + 'display=' + from)
    await edit({ display: to, layout })
    const saved = await save()
    assert.equal(saved.config.display, to)
    assert.equal(saved.result, null, from + ' -> ' + to + ' must clear incompatible data')
    await openMenu('Refresh now')
    await page.waitForFunction(() => window.saved[0].result !== null)
    CustomFeedWidgetInstanceSchema.parse(await page.evaluate(() => window.saved[0]))
  }
  await page.goto(url + 'display=feed')
  await edit({ instructions: 'Read recent records.' })
  assert.equal((await save()).result.items[0].title, 'Alice')

  await page.goto(url + 'display=feed')
  await edit({ display: 'numbers', layout: 'numbers-highlight' })
  await page.evaluate(() => window.editor.onPreview(window.editor.draft, crypto.randomUUID()))
  await page.waitForFunction(() => window.editor.previewResult?.display === 'numbers')
  assert.equal((await save()).result.display, 'numbers')

  await page.goto(url + 'display=feed')
  await edit({ display: 'numbers', layout: 'numbers-highlight' })
  await page.evaluate(() => window.editor.onPreview(window.editor.draft, crypto.randomUUID()))
  await page.waitForFunction(() => window.editor.previewResult?.display === 'numbers')
  await page.evaluate(() => window.editor.onChange({ ...window.editor.draft, instructions: 'A different request.' }))
  assert.equal((await save()).result, null, 'An outdated preview must not be saved')
  console.log('PASS: type changes, refresh after save, compatible edits, matching and outdated previews')

  await page.goto(url + 'display=feed&preview-outcome=question')
  await edit({ instructions: 'Read website traffic.' })
  const clarification = await page.evaluate(() => window.editor.onPreview(window.editor.draft, crypto.randomUUID()))
  assert.equal(clarification.assistantMessage, 'Which website should this widget use?')
  assert.equal(clarification.result, null)
  await page.waitForFunction(() => !window.editor.previewing)
  assert.equal(await page.evaluate(() => window.editor.error), '', 'Preview prose stays in the conversation, not the error banner')
  assert.equal(await page.evaluate(() => window.editor.previewResult), null)

  await page.goto(url + 'display=feed&preview-outcome=error')
  await edit({ instructions: 'Read website traffic.' })
  const previewError = await page.evaluate(async () => {
    try { await window.editor.onPreview(window.editor.draft, crypto.randomUUID()) }
    catch (error) { return error.message }
  })
  assert.equal(previewError, 'Connection unavailable')
  await page.waitForFunction(() => window.editor.error === 'Connection unavailable')

  await page.goto(url + 'display=feed&preview-outcome=question')
  await openMenu('Refresh now')
  await page.waitForFunction(() => window.saved[0].refreshState.pauseReason === 'Which website should this widget use?')
  assert.equal(await page.evaluate(() => window.saved[0].result.items[0].title), 'Alice')
  console.log('PASS: preview questions remain conversational, actual errors remain visible, saved refreshes still pause')

  for (const sameTime of [false, true]) {
    for (const fail of [false, true]) {
      await page.goto(url + 'display=feed' + (sameTime ? '&same-time=1' : ''))
      await page.getByText('Alice', { exact: true }).click()
      await page.getByRole('menuitem', { name: 'Ask about this', exact: true }).click()
      await page.getByRole('textbox', { name: 'Ask Marble about Records' }).fill('Inspect this record')
      await page.getByRole('button', { name: 'Ask Marble', exact: true }).click()
      await page.waitForFunction(() => window.asks.length === 1)
      assert.deepEqual(await page.evaluate(() => window.asks[0].selections), [{ kind: 'feed-item', itemIndex: 0 }])
      await openMenu('Refresh now')
      await page.waitForFunction(() => window.saved[0].result.items[0].title === 'Bob')
      await page.evaluate(fail => window.finishQuestion(fail), fail)
      await page.getByRole('button', { name: 'Ask Marble', exact: true }).waitFor()
      assert.equal(await page.getByRole('textbox').inputValue(), 'Inspect this record')
      assert.equal(await page.getByRole('button', { name: /Remove .* from selected widget context/ }).count(), 0)
      await page.getByRole('button', { name: 'Ask Marble', exact: true }).click()
      await page.waitForFunction(() => window.asks.length === 2)
      assert.deepEqual(await page.evaluate(() => window.asks[1].selections), [])
      await page.evaluate(() => window.finishQuestion(false))
    }
  }
  await page.goto(url + 'display=feed')
  await page.getByText('Alice', { exact: true }).click()
  await page.getByRole('menuitem', { name: 'Ask about this', exact: true }).click()
  await page.getByRole('textbox').fill('Inspect this record')
  await page.getByRole('button', { name: 'Ask Marble', exact: true }).click()
  await page.waitForFunction(() => window.asks.length === 1)
  await page.evaluate(() => window.finishQuestion(true))
  await page.getByRole('button', { name: 'Ask Marble', exact: true }).click()
  await page.waitForFunction(() => window.asks.length === 2)
  assert.deepEqual(await page.evaluate(() => window.asks[1].selections), [{ kind: 'feed-item', itemIndex: 0 }])
  console.log('PASS: success/failure after reordered refresh, equal timestamps, unchanged-result retry')
  assert.deepEqual(errors, [])
  console.log('PASS: no browser errors')
} finally {
  await browser.close()
  await server.close()
}
