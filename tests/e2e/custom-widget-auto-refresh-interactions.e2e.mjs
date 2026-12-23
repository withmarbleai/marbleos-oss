import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { APP_ROOT } from './e2e-app-harness.mjs'

// Run the actual widget layer, card, connection hook, and queue. Only IPC
// and unrelated library/workshop views are controlled.
const repository = path.resolve(process.argv[2] ?? APP_ROOT)
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'widget-refresh-interactions-'))
const entry = `
import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { TalkCustomFeedWidgetsLayer } from '/src/components/talk-mode/widgets/custom-feed-widgets-layer.tsx'
import { useComposioConnections } from '/src/components/talk-mode/use-composio-connections.ts'
const noop = () => {}
const readinessScenario = new URLSearchParams(location.search).get('scenario') === 'readiness'
const connections = [
  {id:'__builtin_sheets', name:'Sheets', tools:[]},
  {id:'custom-source', name:'Custom source', mcpServerName:'custom-source', tools:[]},
]
const makeResult = value => ({
  display:'numbers', updatedAt:new Date().toISOString(),
  groups:[{title:null, values:[{label:'Count',value,actions:[]}]}],
})
const fixture = (name, connectionId) => ({
  boardId:'board-default', minimized:false, position:{x:name === 'Conversation' ? 28 : 410,y:80},
  config:{id:name,templateId:null,name,instructions:name,connectionIds:[connectionId],display:'numbers',layout:'numbers-highlight'},
  result:makeResult('42'),
  refreshState:{intervalMinutes:1,nextRefreshAt:readinessScenario ? null : new Date(Date.now()+60000).toISOString(),pauseReason:null},
})
const widgets = readinessScenario
  ? [fixture('Builtin', '__builtin_sheets'), fixture('Custom', 'custom-source'), fixture('Missing', 'missing-source')]
  : [fixture('Conversation', '__builtin_sheets'), fixture('Neighbor', 'custom-source')]
window.qa = {asks:[],refreshes:[],saved:widgets,answers:[],pendingRefreshes:new Map(),readiness:false}
window.marble = {
  loadTalkCustomWidgets: async () => ({initialized:true, widgets}),
  saveTalkCustomWidgets: async ({widgets}) => {window.qa.saved=widgets},
  onCodexEvent: () => noop,
  onTalkCustomWidgetToolCall: () => noop,
  stopCodexRun: async () => {},
  readComposioStartupSync: async () => ({connections:[],error:readinessScenario ? 'Fixture startup sync failed.' : null}),
  onComposioStartupSyncFinished: listener => {window.qa.syncFinished=listener; return noop},
  askTalkCustomWidget: request => {
    window.qa.asks.push(request)
    return new Promise(resolve => {window.qa.answers.push(answer => resolve({answer}))})
  },
  refreshTalkCustomFeedWidget: request => {
    window.qa.refreshes.push(request.instructions)
    return new Promise(resolve => {
      window.qa.pendingRefreshes.set(request.instructions, () => {
        window.qa.pendingRefreshes.delete(request.instructions)
        resolve({assistantMessage:'Refreshed.',result:makeResult('84')})
      })
    })
  },
}
function Fixture() {
  const {connectionsReady} = useComposioConnections(true)
  const [boardId, setBoardId] = useState('board-default')
  window.qa.readiness = connectionsReady
  window.qa.setBoard = setBoardId
  return React.createElement(TalkCustomFeedWidgetsLayer, {
    boardRef:{current:document.getElementById('root')},workspaceRoot:'/tmp/widget-refresh-fixture',
    workspaceFiles:[],appearanceMode:'dark',activeBoardId:boardId,
    availableConnections:connections,connectionsReady,knownConnections:connections,
    interactive:true,hidden:false,active:true,surfaceStyle:{},surfaceTransition:'none',
    onActivate:noop,onEditorOpenChange:noop,onBrowseConnections:noop,onContinueAsTask:async()=> 'task',
    onBoardTransferDragMove:noop,onBoardTransferDrop:noop,onBoardTransferCancel:noop,onBoardTransferComplete:noop,
  })
}
createRoot(document.getElementById('root')).render(React.createElement(Fixture))
`

const server = await createServer({
  root: repository,
  configFile: false,
  envDir: temporary,
  cacheDir: path.join(temporary, 'vite-cache'),
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false },
  optimizeDeps: { entries: [], include: [
    'react', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime',
    'lucide-react', 'zod', 'react-markdown', 'remark-gfm', 'style-to-js',
  ] },
  plugins: [{
    name: 'widget-refresh-fixture',
    resolveId(source, importer) {
      if (source === '/widget-refresh-fixture.js') return '\0widget-refresh-fixture'
      if (importer?.endsWith('/custom-feed-widgets-layer.tsx')) {
        if (source === './custom-feed-widget-workshop') return '\0fixture-workshop'
        if (source === './custom-feed-widget-library') return '\0fixture-library'
      }
    },
    load(id) {
      if (id === '\0widget-refresh-fixture') return entry
      if (id === '\0fixture-workshop') return 'export function TalkCustomFeedWidgetWorkshop() { return null }'
      if (id === '\0fixture-library') return 'export function TalkCustomFeedWidgetLibrary() { return null }'
    },
    configureServer(vite) {
      vite.middlewares.use((request, response, next) => {
        if (!request.url?.startsWith('/widget-refresh-fixture.html')) return next()
        response.setHeader('content-type', 'text/html')
        response.end('<!doctype html><div id="root" style="position:relative;width:1100px;height:800px"></div><script type="module" src="/widget-refresh-fixture.js"></script>')
      })
    },
  }],
})

let browser
try {
  await server.listen()
  browser = await chromium.launch({ headless: true, channel: 'chrome' })
  const page = await browser.newPage()
  page.setDefaultTimeout(10_000)
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  await page.route('**/*', (route) => route.request().url().startsWith('http://127.0.0.1:')
    ? route.continue() : route.abort())
  await page.clock.install({ time: new Date('2026-09-10T12:00:00Z') })
  await page.clock.pauseAt(new Date('2026-09-10T12:00:01Z'))
  const url = `http://127.0.0.1:${server.httpServer.address().port}/widget-refresh-fixture.html`
  const input = page.getByRole('textbox', { name: 'Ask Marble about Conversation' })
  const refreshes = () => page.evaluate(() => window.qa.refreshes)
  async function waitForRefresh(name, count = 1) {
    await page.waitForFunction(({ name, count }) =>
      window.qa.refreshes.filter((value) => value === name).length === count, { name, count })
  }
  async function finishRefresh(name) {
    await page.evaluate((name) => window.qa.pendingRefreshes.get(name)(), name)
    await page.waitForFunction((name) => window.qa.saved.find((widget) => widget.config.id === name)
      .result.groups[0].values[0].value === '84', name)
  }
  async function ask(question, count) {
    await input.fill(question)
    await page.getByRole('button', { name: 'Ask Marble', exact: true }).first().click()
    await page.waitForFunction((count) => window.qa.asks.length === count, count)
  }
  async function answer(value) {
    await page.evaluate((value) => window.qa.answers.shift()(value), value)
    await page.getByText(value, { exact: true }).waitFor()
  }
  async function nextInterval(neighborCount) {
    await page.clock.fastForward(61_000)
    await waitForRefresh('Neighbor', neighborCount)
    await finishRefresh('Neighbor')
  }

  await page.goto(`${url}?scenario=readiness`)
  await waitForRefresh('Builtin')
  assert.deepEqual(await refreshes(), ['Builtin'])
  await finishRefresh('Builtin')
  await waitForRefresh('Custom')
  await finishRefresh('Custom')
  assert.equal(await page.evaluate(() => window.qa.readiness), false)
  assert.deepEqual(await refreshes(), ['Builtin', 'Custom'])
  assert.equal(await page.evaluate(() => window.qa.saved.find((widget) => widget.config.id === 'Missing').refreshState.pauseReason), null)
  await page.evaluate(() => window.qa.syncFinished({ connections: [], error: null }))
  await page.waitForFunction(() => window.qa.saved.find((widget) => widget.config.id === 'Missing').refreshState.pauseReason !== null)
  assert.deepEqual(await refreshes(), ['Builtin', 'Custom'])
  console.log('PASS: A failed Composio sync allows available builtin/MCP widgets; unresolved connections wait, then retain normal failure handling.')

  await page.goto(url)
  await input.waitFor()
  await input.fill('A draft question')
  await nextInterval(1)
  assert.equal(await input.inputValue(), 'A draft question')
  assert.deepEqual(await refreshes(), ['Neighbor'])
  await ask('Explain the count', 1)
  await answer('First answer')
  await nextInterval(2)
  await page.getByText('First answer', { exact: true }).waitFor()
  await ask('Explain your answer in more detail', 2)
  assert.deepEqual(await page.evaluate(() => window.qa.asks[1].history), [
    { question: 'Explain the count', answer: 'First answer' },
  ])
  await nextInterval(3)
  await answer('Follow-up answer')
  assert.deepEqual(await refreshes(), ['Neighbor', 'Neighbor', 'Neighbor'])
  await page.getByRole('tab', { name: 'Live', exact: true }).click()
  await nextInterval(4)
  assert.equal(await page.getByRole('tab', { name: 'Answer', exact: true }).count(), 1)
  await page.getByRole('tab', { name: 'Answer', exact: true }).click()
  await page.getByText('Follow-up answer', { exact: true }).waitFor()
  console.log('PASS: Drafts, pending answers, and retained follow-up history survive refresh deadlines while other widgets continue refreshing.')

  await page.getByRole('button', { name: 'Close widget answer', exact: true }).click()
  await waitForRefresh('Conversation')
  await finishRefresh('Conversation')
  assert.equal((await refreshes()).filter((name) => name === 'Conversation').length, 1)
  console.log('PASS: Closing the conversation immediately starts one overdue refresh.')

  await ask('Explain the new count', 3)
  assert.deepEqual(await page.evaluate(() => window.qa.asks[2].history), [])
  await answer('Answer before manual refresh')
  await page.getByRole('button', { name: 'Conversation options', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Refresh now', exact: true }).click()
  await waitForRefresh('Conversation', 2)
  await finishRefresh('Conversation')
  await page.getByText('Answer before manual refresh', { exact: true }).waitFor({ state: 'detached' })
  console.log('PASS: Explicit manual refresh still replaces the result and clears the prior conversation.')

  await ask('Keep this answer while I change boards', 4)
  await answer('Board change answer')
  await nextInterval(5)
  await page.evaluate(() => window.qa.setBoard('another-board'))
  await waitForRefresh('Conversation', 3)
  await finishRefresh('Conversation')
  assert.deepEqual(pageErrors, [])
  console.log('PASS: Unmounting the card releases its refresh deferral; no browser errors occurred.')
} finally {
  await browser?.close()
  await server.close()
  await fs.rm(temporary, { recursive: true, force: true })
}
