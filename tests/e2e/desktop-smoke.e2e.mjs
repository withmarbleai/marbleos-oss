import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { _electron as electron } from 'playwright'
import { APP_ROOT, UI_TIMEOUT_MS, isolatedDesktopEnv } from './e2e-app-harness.mjs'

const executablePath = process.env.ELECTRON_EXECUTABLE_PATH
assert.ok(executablePath, 'Set ELECTRON_EXECUTABLE_PATH to the Electron executable.')
const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'marble-desktop-smoke-'))
const env = isolatedDesktopEnv(tempRoot)
let desktop
try {
  await mkdir(env.MARBLEOS_USER_DATA_DIR)
  desktop = await electron.launch({
    executablePath,
    args: [path.join(APP_ROOT, 'tests/e2e/fixtures/desktop-smoke-main.mjs')],
    cwd: APP_ROOT,
    env,
    timeout: UI_TIMEOUT_MS,
  })
  const page = await desktop.firstWindow({ timeout: UI_TIMEOUT_MS })
  page.setDefaultTimeout(UI_TIMEOUT_MS)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))

  const setup = page.getByRole('heading', { name: 'Set up Apify', exact: true })
  await setup.waitFor()
  await page.getByLabel('Apify API key', { exact: true }).press('Tab')
  assert.equal(await page.getByRole('button', { name: 'Show Apify API key' }).evaluate(
    button => button === document.activeElement,
  ), true)
  await page.getByRole('button', { name: 'OK', exact: true }).click()
  await setup.waitFor({ state: 'hidden' })
  await page.reload()
  await page.getByRole('button', { name: 'Open Talk settings' }).waitFor()
  assert.equal(await setup.count(), 0)
  const bootstrap = await page.evaluate(() => window.marble.getBootstrap())
  assert.equal(bootstrap.aiConnection.configured, false)
  assert.deepEqual(bootstrap.providerKeys, {
    apify: false, composio: false, openai: false, claude: false,
  })
  assert.equal(
    path.dirname(await realpath(bootstrap.workspaceRoot)),
    await realpath(path.join(env.MARBLEOS_USER_DATA_DIR, 'Workspaces')),
  )

  await page.getByRole('button', { name: 'Connect an AI provider' }).click()
  await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Continue with ChatGPT' }).waitFor()
  await page.getByRole('button', { name: 'ChatGPT account', exact: true }).click()
  const choices = page.getByRole('listbox').getByRole('option')
  await choices.first().waitFor()
  assert.equal(await choices.count(), 3)
  await choices.filter({ hasText: 'OpenAI key' }).click()
  assert.equal(await page.getByLabel('OpenAI API key', { exact: true }).inputValue(), '')
  await page.getByRole('button', { name: 'OpenAI key', exact: true }).click()
  await choices.filter({ hasText: 'Claude key' }).click()
  assert.equal(await page.getByLabel('Claude API key', { exact: true }).inputValue(), '')
  await page.getByRole('combobox', { name: 'Claude model' }).waitFor()
  for (const name of ['Apify', 'Composio']) {
    await page.getByRole('button', { name: 'Add ' + name + ' API key' }).waitFor()
  }
  const exampleKey = 'example-apify-key-for-desktop-smoke'
  await page.getByRole('button', { name: 'Add Apify API key' }).click()
  const keyInput = page.getByLabel('Apify API key', { exact: true })
  await keyInput.fill(exampleKey)
  await page.getByRole('button', { name: 'Save key', exact: true }).click()
  const manageKey = page.getByRole('button', { name: 'Manage Apify API key' })
  await manageKey.waitFor()
  const saved = await page.evaluate(() => window.marble.getBootstrap())
  assert.equal(saved.providerKeys.apify, true)
  assert.equal(saved.aiConnection.configured, false)
  assert.equal(JSON.stringify(saved).includes(exampleKey), false)
  for (const file of ['provider-credentials.enc', 'settings.json']) {
    const bytes = await readFile(path.join(env.MARBLEOS_USER_DATA_DIR, file))
    assert.equal(bytes.includes(exampleKey), false)
  }
  await manageKey.click()
  assert.equal(await keyInput.inputValue(), '')
  await page.getByRole('button', { name: 'Remove key', exact: true }).click()
  await page.getByRole('button', { name: 'Add Apify API key' }).waitFor()
  assert.equal(await page.evaluate(async () => (await window.marble.getBootstrap()).providerKeys.apify), false)
  await page.getByRole('button', { name: 'Close settings' }).click()
  await page.getByRole('button', { name: 'Connect an AI provider' }).waitFor()

  // Simulate a fresh renderer profile with an optional key at setup.
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await setup.waitFor()
  await keyInput.fill(exampleKey)
  await page.getByRole('button', { name: 'OK', exact: true }).click()
  await setup.waitFor({ state: 'hidden' })
  await page.reload()
  await page.getByRole('button', { name: 'Open Talk settings' }).waitFor()
  assert.equal(await setup.count(), 0)
  assert.equal(await page.evaluate(async () => (await window.marble.getBootstrap()).providerKeys.apify), true)

  const network = await desktop.evaluate(() => globalThis.smokeNetwork)
  assert.ok(network.loadedRenderer, 'The observer must see the initial renderer navigation.')
  assert.deepEqual(network.externalHosts, [], 'Unexpected external requests during startup or settings.')
  assert.deepEqual(errors, [])
} finally {
  await desktop?.close()
  await rm(tempRoot, { recursive: true, force: true })
}
console.log('Fresh desktop launch and AI settings passed without credentials or external requests.')
