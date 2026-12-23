import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

import { buildCustomMcpServerConfigEdit } from '../../electron/custom-mcp-config.mjs'
import {
  buildManagedPlaywrightMcpConfigInput,
  readManagedPlaywrightMcpRecordFromServer,
} from '../../electron/managed-playwright-mcp.mjs'

const source = readFileSync(new URL('../../electron/main.mjs', import.meta.url), 'utf8')
const migrationStart = source.indexOf('async function syncManagedPlaywrightMcpServersViaAppServer() {')
const migrationEnd = source.indexOf('\n// Codex 0.118', migrationStart)
const startupStart = source.indexOf(
  '  await syncManagedPlaywrightMcpServersViaAppServer()',
  source.indexOf('app.whenReady().then'),
)
const startupEnd = source.indexOf('  createWindow()', startupStart) + '  createWindow()'.length
assert.ok(migrationStart >= 0 && migrationEnd > migrationStart)
assert.ok(startupStart >= 0 && startupEnd > startupStart)

function legacyServer(name, args = []) {
  return {
    name,
    enabled: true,
    transport: {
      type: 'stdio',
      command: '/bundled/node',
      args: [
        '/app/electron/mcp-wrap-read-only.mjs',
        '/bundled/npx',
        '@playwright/mcp@latest',
        ...args,
      ],
      env: {},
    },
  }
}

function createStartupHarness(servers, managedPlaywrightMcpServers = {}) {
  const settings = { managedPlaywrightMcpServers }
  const result = { windowCreated: false, started: [], edits: [], errors: [], settings }
  const context = vm.createContext({
    Error,
    settings,
    readManagedPlaywrightMcpRecordFromServer,
    buildManagedPlaywrightMcpConfigInput,
    buildCustomMcpServerConfigEdit,
    readConfiguredMcpServers: async () => servers,
    getManagedPlaywrightMcpRecord: (name) => settings.managedPlaywrightMcpServers[name] ?? null,
    ensureManagedPlaywrightMcpManager: () => ({
      start: async (record) => {
        result.started.push(record.name)
        return { url: 'http://localhost:43210/mcp' }
      },
    }),
    saveSettings: async () => {},
    writeMcpConfigEditsViaAppServer: async (_caller, edits) => result.edits.push(...edits),
    loadSavedTasksState: async () => {},
    startAgentServer: async () => {},
    createWindow: () => { result.windowCreated = true },
    console: { error: (...args) => result.errors.push(args) },
  })
  return {
    result,
    start: () => vm.runInContext(
      `${source.slice(migrationStart, migrationEnd)}\n(async () => {\n${source.slice(startupStart, startupEnd)}\n})()`,
      context,
    ),
  }
}

for (const args of [['--isolated'], ['--host', '127.0.0.1'], ['--host=127.0.0.1'], ['--port=9000']]) {
  test(`startup preserves unsupported legacy ${args[0]} config and migrates other servers`, async () => {
    const servers = [legacyServer('legacy', args), legacyServer('compatible')]
    const originalServers = structuredClone(servers)
    const { result, start } = createStartupHarness(servers)

    await start()

    assert.equal(result.windowCreated, true)
    assert.deepEqual(servers, originalServers)
    assert.deepEqual(result.started, ['compatible'])
    assert.deepEqual(result.edits.map((edit) => edit.keyPath), ['mcp_servers.compatible'])
    assert.equal(result.settings.managedPlaywrightMcpServers.legacy, undefined)
    assert.equal(result.errors.length, 1)
    assert.equal(result.errors[0][1].name, 'legacy')
    assert.match(result.errors[0][1].message, /Remove/)
  })
}

test('a legacy configuration replacing a managed record cannot block startup or be overwritten', async () => {
  const server = legacyServer('playwright', ['--isolated'])
  const originalServer = structuredClone(server)
  const oldRecord = readManagedPlaywrightMcpRecordFromServer(legacyServer('playwright'))
  oldRecord.lastUrl = 'http://localhost:43209/mcp'
  const { result, start } = createStartupHarness([server], { playwright: oldRecord })

  await start()

  assert.equal(result.windowCreated, true)
  assert.deepEqual(server, originalServer)
  assert.deepEqual(result.started, [])
  assert.deepEqual(result.edits, [])
  assert.equal(result.settings.managedPlaywrightMcpServers.playwright, undefined)
  assert.equal(result.errors.length, 1)
})
