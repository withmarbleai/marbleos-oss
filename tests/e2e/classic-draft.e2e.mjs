import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import {
  closeIsolatedElectronApp,
  configureFakeCodex,
  launchIsolatedElectronApp,
} from './e2e-app-harness.mjs'

const session = await launchIsolatedElectronApp({
  tempPrefix: 'marble-oss-classic-',
  useBuiltRenderer: true,
  appArgs: ['--agent-mode', '--agent-token=' + randomUUID()],
  fakeCodexOptions: { completeTurn: true, completionText: 'Example completed.' },
})
const { page } = session
try {
  await configureFakeCodex(session)
  await page.evaluate(() => window.marble.setExperienceMode('classic'))
  await page.reload()
  await page.waitForFunction(() => window.__marbleAgent?.runWorkflowPrompt !== undefined)
  await page.getByText('My Workspace', { exact: true }).first().waitFor()
  const run = await page.evaluate(() => window.__marbleAgent.runWorkflowPrompt({
    prompt: 'Make a note',
    label: 'A test task',
    sandboxMode: 'read-only',
  }))
  await page.waitForFunction(
    id => window.__marbleAgent.getWorkflowRun(id)?.status === 'completed',
    run.runId,
  )
  const box = page.getByPlaceholder('Write a message...', { exact: true })
  await box.waitFor()
  await page.evaluate(() => window.marble.setProviderKey({ provider: 'openai', apiKey: '' }))
  await page.reload()
  await page.getByText('A test task', { exact: true }).first().click()
  const draft = 'Keep the follow-up after disconnecting.'
  await box.fill(draft)
  await box.press('Enter')
  await page.getByText('API keys', { exact: true }).first().waitFor()
  assert.equal(await box.inputValue(), draft)
  console.log('Classic keeps the follow-up draft when a disconnected provider opens Settings.')
} finally {
  await closeIsolatedElectronApp(session)
}
