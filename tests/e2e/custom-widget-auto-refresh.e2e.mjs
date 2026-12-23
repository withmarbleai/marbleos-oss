import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import {
  APP_ROOT,
  closeIsolatedElectronApp,
  launchIsolatedElectronApp,
  waitForMarbleApi,
} from './e2e-app-harness.mjs'

// Exercise the shipped renderer, IPC, and SQLite. Only the provider refresh
// response is controlled, so queue ordering and failure recovery are repeatable.
const appPath = process.argv[2]
assert.ok(appPath?.endsWith('.app'), 'Pass a packaged .app path.')
const output = path.join(APP_ROOT, '.tmp', 'widget-auto-refresh-packaged')
await fs.mkdir(output, { recursive: true })
let session
const evidence = { package: appPath, checks: [] }
let workspaceRoot

function record(check, details = {}) {
  evidence.checks.push({ check, ...details })
  console.log(check, JSON.stringify(details))
}

async function installControlledRefresh(app) {
  await app.evaluate(({ ipcMain }) => {
    globalThis.widgetRefreshQa = { calls: [], pending: new Map(), active: 0, maxActive: 0, questions: [], pendingAnswers: [] }
    ipcMain.removeHandler('app:refresh-talk-custom-feed-widget')
    ipcMain.handle('app:refresh-talk-custom-feed-widget', async (_event, input) => {
      const state = globalThis.widgetRefreshQa
      state.calls.push(input.instructions)
      state.active += 1
      state.maxActive = Math.max(state.maxActive, state.active)
      try {
        return await new Promise((resolve, reject) => {
          state.pending.set(input.instructions, { resolve, reject })
        })
      } finally {
        state.active -= 1
        state.pending.delete(input.instructions)
      }
    })
    ipcMain.removeHandler('app:ask-talk-custom-widget')
    ipcMain.handle('app:ask-talk-custom-widget', async (_event, input) => {
      const state = globalThis.widgetRefreshQa
      state.questions.push(input)
      return new Promise((resolve) => state.pendingAnswers.push((answer) => resolve({ answer })))
    })
  })
}

async function calls() {
  return session.electronApp.evaluate(() => ({
    calls: globalThis.widgetRefreshQa.calls,
    active: globalThis.widgetRefreshQa.active,
    maxActive: globalThis.widgetRefreshQa.maxActive,
    questionCount: globalThis.widgetRefreshQa.questions.length,
  }))
}

async function waitForCall(count, kind = 'refresh') {
  const deadline = Date.now() + 90_000
  while (Date.now() < deadline) {
    const state = await calls()
    if ((kind === 'question' ? state.questionCount : state.calls.length) >= count) return state
    await delay(100)
  }
  throw new Error(`Expected ${kind} ${count}; received ${JSON.stringify(await calls())}`)
}

async function complete(name, failure = false) {
  await session.electronApp.evaluate((_electron, { name, failure }) => {
    const pending = globalThis.widgetRefreshQa.pending.get(name)
    if (!pending) throw new Error(`No refresh pending for ${name}`)
    if (failure) {
      pending.reject(new Error('Reconnect the fixture account.'))
      return
    }
    pending.resolve({
      assistantMessage: 'Fixture refreshed.',
      result: {
        display: 'numbers', updatedAt: new Date().toISOString(),
        groups: [{ title: null, values: [{ label: 'Count', value: '84', actions: [] }] }],
      },
    })
  }, { name, failure })
}

async function widgets() {
  return session.page.evaluate(async (root) =>
    (await window.marble.loadTalkCustomWidgets({ workspaceRoot: root })).widgets,
  workspaceRoot)
}

async function waitForSaved(predicate) {
  const deadline = Date.now() + 15_000
  while (Date.now() < deadline) {
    const saved = await widgets()
    if (predicate(saved)) return saved
    await delay(100)
  }
  throw new Error('Expected widget state was not saved to SQLite.')
}

async function launch(previousProfile = null) {
  const launched = await launchIsolatedElectronApp({
    tempPrefix: 'marble-widget-refresh-packaged-',
    packagedAppPath: path.resolve(appPath),
    preservePackagedSignature: true,
    timeoutMs: 120_000,
    fakeCodexOptions: { completeTurn: true },
    prepareUserData: async ({ userDataDir }) => {
      if (previousProfile) {
        // The app is closed before its profile is copied for the next launch.
        await fs.cp(previousProfile, userDataDir, { recursive: true })
      }
    },
  })
  await installControlledRefresh(launched.electronApp)
  assert.equal(launched.runtimeMetadata.isPackaged, true)
  await waitForMarbleApi(launched.page)
  return launched
}

try {
  session = await launch()
  evidence.runtime = session.runtimeMetadata
  record('Original signed package launched with an isolated profile.', session.runtimeMetadata)
  workspaceRoot = await session.page.evaluate(async () => {
    await window.marble.setExperienceMode('talk-beta')
    const workspace = await window.marble.createFreshWorkspace(`Widget Refresh QA ${Date.now()}`)
    const now = Date.now()
    function widget(name, overdueHours, intervalMinutes = 60, pauseReason = null) {
      const index = ['Alpha', 'Beta', 'Broken', 'Future'].indexOf(name)
      return {
        boardId: 'board-default', minimized: false,
        config: {
          id: name.toLowerCase(), templateId: null, name, instructions: name,
          connectionIds: ['__builtin_sheets'], display: 'numbers', layout: 'numbers-highlight',
        },
        position: { x: 30 + (index % 2) * 360, y: 150 + Math.floor(index / 2) * 260 },
        result: {
          display: 'numbers', updatedAt: new Date(now - 86_400_000).toISOString(),
          groups: [{ title: null, values: [{ label: 'Count', value: '42', actions: [] }] }],
        },
        refreshState: {
          intervalMinutes, nextRefreshAt: new Date(now - overdueHours * 3_600_000).toISOString(), pauseReason,
        },
      }
    }
    await window.marble.saveTalkCustomWidgets({ workspaceRoot: workspace.root, widgets: [
      widget('Alpha', 6), widget('Beta', 3, 15), widget('Broken', 1), widget('Future', -12),
    ] })
    return workspace.root
  })
  await session.page.reload({ waitUntil: 'domcontentloaded' })
  record('Saved overdue, future, and failure fixtures through packaged IPC.')
  assert.deepEqual((await waitForCall(1)).calls, ['Alpha'])
  assert.equal((await calls()).active, 1)
  await complete('Alpha')
  assert.deepEqual((await waitForCall(2)).calls, ['Alpha', 'Beta'])
  await complete('Beta')
  assert.deepEqual((await waitForCall(3)).calls, ['Alpha', 'Beta', 'Broken'])
  await complete('Broken', true)
  await waitForSaved((saved) => saved.find((item) => item.config.name === 'Broken')?.refreshState.pauseReason)
  assert.equal((await calls()).maxActive, 1)
  assert.equal((await calls()).calls.length, 3)
  const initial = await widgets()
  assert.equal(initial.find((item) => item.config.name === 'Broken').result.groups[0].values[0].value, '42')
  record('Overdue widgets ran once in order; failure kept old data; future widget did not run.')

  for (const name of ['Alpha', 'Beta']) {
    await session.page.getByRole('button', { name: `${name} options`, exact: true }).click()
    await session.page.getByRole('combobox', { name: `${name} auto-refresh interval` }).selectOption('1')
    await waitForSaved((saved) => saved.find((item) => item.config.name === name)?.refreshState.intervalMinutes === 1)
    if (name === 'Alpha') await session.page.screenshot({ path: path.join(output, 'interval-menu.png') })
    await session.page.keyboard.press('Escape')
  }
  const beforeClose = await widgets()
  const savedPause = beforeClose.find((item) => item.config.name === 'Broken').refreshState.pauseReason
  assert.match(savedPause, /Reconnect the fixture account\./)
  const nextDue = Math.max(...beforeClose.filter((item) => ['Alpha', 'Beta'].includes(item.config.name))
    .map((item) => Date.parse(item.refreshState.nextRefreshAt)))
  const previousProfile = session.userDataDir
  await closeIsolatedElectronApp(session)
  session = null
  record('Closed packaged app with both widgets configured for one minute.')
  // Wait for their actual persisted deadlines to pass while no app is running.
  await delay(Math.max(0, nextDue - Date.now()) + 1000)
  const restartedAt = Date.now()
  session = await launch(previousProfile)
  assert.deepEqual((await waitForCall(1)).calls, ['Alpha'])
  await complete('Alpha')
  assert.deepEqual((await waitForCall(2)).calls, ['Alpha', 'Beta'])
  await complete('Beta')
  const restarted = await waitForSaved((saved) => saved.filter((item) => ['Alpha', 'Beta'].includes(item.config.name))
    .every((item) => Date.parse(item.result.updatedAt) >= restartedAt && Date.parse(item.refreshState.nextRefreshAt) > Date.now()))
  assert.equal((await calls()).maxActive, 1)
  assert.equal((await calls()).calls.length, 2)
  for (const name of ['Alpha', 'Beta']) {
    const widget = restarted.find((item) => item.config.name === name)
    assert.equal(widget.refreshState.intervalMinutes, 1)
    const scheduledAfterResult = Date.parse(widget.refreshState.nextRefreshAt) - Date.parse(widget.result.updatedAt)
    assert.ok(scheduledAfterResult >= 60_000 && scheduledAfterResult < 62_000)
  }
  assert.equal(restarted.find((item) => item.config.name === 'Broken').refreshState.pauseReason, savedPause)
  record('Real app restart caught up overdue widgets sequentially and retained intervals and failure pauses.')

  await session.page.getByRole('button', { name: 'Broken options', exact: true }).click()
  await session.page.getByRole('menuitem', { name: 'Refresh now', exact: true }).click()
  assert.deepEqual((await waitForCall(3)).calls, ['Alpha', 'Beta', 'Broken'])
  await complete('Broken')
  await waitForSaved((saved) => saved.find((item) => item.config.name === 'Broken')?.refreshState.pauseReason === null)
  record('Manual refresh cleared the persisted failure pause.')
  const scheduledRunAfter = Date.now()
  assert.deepEqual((await waitForCall(4)).calls, ['Alpha', 'Beta', 'Broken', 'Alpha'])
  await complete('Alpha')
  assert.deepEqual((await waitForCall(5)).calls, ['Alpha', 'Beta', 'Broken', 'Alpha', 'Beta'])
  await complete('Beta')
  await waitForSaved((saved) => saved.filter((item) => ['Alpha', 'Beta'].includes(item.config.name))
    .every((item) => Date.parse(item.result.updatedAt) >= scheduledRunAfter && Date.parse(item.refreshState.nextRefreshAt) > Date.now()))
  assert.equal((await calls()).maxActive, 1)
  record('Real one-minute timers refreshed both widgets again while the packaged app remained open.')

  const alphaInput = session.page.getByRole('textbox', { name: 'Ask Marble about Alpha', exact: true })
  await alphaInput.fill('Explain the count.')
  await alphaInput.press('Enter')
  await waitForCall(1, 'question')
  await session.electronApp.evaluate(() => globalThis.widgetRefreshQa.pendingAnswers.shift()('The count is 84.'))
  await session.page.getByText('The count is 84.', { exact: true }).waitFor()
  await alphaInput.fill('Explain your answer in more detail.')
  await alphaInput.press('Enter')
  await waitForCall(2, 'question')
  assert.deepEqual(await session.electronApp.evaluate(() => globalThis.widgetRefreshQa.questions[1].history), [
    { question: 'Explain the count.', answer: 'The count is 84.' },
  ])
  const alphaBeforeQuestion = (await widgets()).find((widget) => widget.config.name === 'Alpha').result.updatedAt
  assert.deepEqual((await waitForCall(6)).calls, ['Alpha', 'Beta', 'Broken', 'Alpha', 'Beta', 'Beta'])
  await complete('Beta')
  assert.equal((await widgets()).find((widget) => widget.config.name === 'Alpha').result.updatedAt, alphaBeforeQuestion)
  await session.electronApp.evaluate(() => globalThis.widgetRefreshQa.pendingAnswers.shift()('The follow-up retained the earlier answer.'))
  await session.page.getByText('The follow-up retained the earlier answer.', { exact: true }).waitFor()
  assert.equal((await calls()).calls.length, 6)
  await session.page.getByRole('button', { name: 'Close widget answer', exact: true }).click()
  assert.deepEqual((await waitForCall(7)).calls, ['Alpha', 'Beta', 'Broken', 'Alpha', 'Beta', 'Beta', 'Alpha'])
  await complete('Alpha')
  await waitForSaved((saved) => saved.find((widget) => widget.config.name === 'Alpha').result.updatedAt !== alphaBeforeQuestion)
  record('A real refresh deadline preserved a pending follow-up while Beta refreshed; closing the conversation caught Alpha up once.')

  await session.page.evaluate(async (root) => {
    const saved = (await window.marble.loadTalkCustomWidgets({ workspaceRoot: root })).widgets
    saved.find((widget) => widget.config.name === 'Alpha').refreshState.nextRefreshAt = new Date(Date.now() - 60_000).toISOString()
    await window.marble.saveTalkCustomWidgets({ workspaceRoot: root, widgets: saved })
  }, workspaceRoot)
  await session.electronApp.evaluate(({ ipcMain }) => {
    globalThis.widgetRefreshQa.connectionReads = 0
    ipcMain.removeHandler('composio:read-startup-sync')
    ipcMain.handle('composio:read-startup-sync', () => {
      globalThis.widgetRefreshQa.connectionReads += 1
      throw new Error('Composio should be idle without a key.')
    })
  })
  await session.page.reload({ waitUntil: 'domcontentloaded' })
  assert.deepEqual((await waitForCall(8)).calls, ['Alpha', 'Beta', 'Broken', 'Alpha', 'Beta', 'Beta', 'Alpha', 'Alpha'])
  assert.equal(await session.electronApp.evaluate(() => globalThis.widgetRefreshQa.connectionReads), 0)
  await complete('Alpha')
  await waitForSaved((saved) => Date.parse(saved.find((widget) => widget.config.name === 'Alpha').refreshState.nextRefreshAt) > Date.now())
  record('Packaged startup refreshed a builtin widget without a Composio key or session.')
  await session.page.screenshot({ path: path.join(output, 'after-restart.png') })
  evidence.passed = true
} catch (error) {
  evidence.passed = false
  evidence.error = String(error.stack ?? error)
  if (session) {
    evidence.profile = session.userDataDir
    evidence.calls = await calls().catch(() => null)
    await session.page.screenshot({ path: path.join(output, 'failure.png') }).catch(() => {})
  }
  throw error
} finally {
  await closeIsolatedElectronApp(session)
  await fs.writeFile(path.join(output, 'results.json'), JSON.stringify(evidence, null, 2))
}
