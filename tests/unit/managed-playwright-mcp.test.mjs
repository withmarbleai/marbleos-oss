import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import test from 'node:test'

import {
  assertManagedPlaywrightMcpArgs,
  buildManagedPlaywrightMcpConfigInput,
  buildManagedPlaywrightMcpLaunchArgs,
  buildManagedPlaywrightMcpSummary,
  createManagedPlaywrightMcpProcessManager,
  createManagedPlaywrightMcpRecord,
  isPlaywrightMcpStdioInput,
  normalizeManagedPlaywrightMcpServers,
  readManagedPlaywrightMcpRecordFromServer,
} from '../../electron/managed-playwright-mcp.mjs'

const PLAYWRIGHT_INPUT = {
  name: 'playwrighta',
  transport: 'stdio',
  command: 'npx',
  args: ['@playwright/mcp@latest'],
  env: {},
  startupTimeoutSec: 15,
  toolTimeoutSec: 60,
}

test('recognizes Playwright MCP package invocations without matching other npx servers', () => {
  assert.equal(isPlaywrightMcpStdioInput(PLAYWRIGHT_INPUT), true)
  assert.equal(
    isPlaywrightMcpStdioInput({
      ...PLAYWRIGHT_INPUT,
      args: ['marble-mcp-server'],
    }),
    false,
  )
  assert.equal(
    isPlaywrightMcpStdioInput({
      ...PLAYWRIGHT_INPUT,
      command: '/opt/tools/playwright-mcp',
      args: [],
    }),
    true,
  )
})

test('adds Marble-owned transport options while preserving a custom profile', () => {
  assert.deepEqual(
    buildManagedPlaywrightMcpLaunchArgs(
      ['@playwright/mcp@latest'],
      { port: 43199, profilePath: '/profiles/playwrighta' },
    ),
    [
      '@playwright/mcp@latest',
      '--host',
      '127.0.0.1',
      '--port',
      '43199',
      '--shared-browser-context',
      '--user-data-dir',
      '/profiles/playwrighta',
    ],
  )

  const customProfileArgs = buildManagedPlaywrightMcpLaunchArgs(
    ['@playwright/mcp@latest', '--user-data-dir=/profiles/custom'],
    { port: 43200, profilePath: '/profiles/default' },
  )
  assert.equal(customProfileArgs.includes('/profiles/default'), false)
  assert.equal(customProfileArgs.includes('--user-data-dir=/profiles/custom'), true)
})

test('rejects Playwright options that conflict with persistent shared ownership', () => {
  assert.throws(
    () => assertManagedPlaywrightMcpArgs(['@playwright/mcp', '--isolated']),
    /cannot preserve browser login state/,
  )
  assert.throws(
    () => assertManagedPlaywrightMcpArgs(['@playwright/mcp', '--port=9000']),
    /Marble manages --port/,
  )
  assert.throws(
    () =>
      assertManagedPlaywrightMcpArgs([
        '@playwright/mcp',
        '--shared-browser-context=false',
      ]),
    /requires a shared browser context/,
  )
})

test('migrates the existing wrapped npx configuration into a managed record', () => {
  const record = readManagedPlaywrightMcpRecordFromServer({
    name: 'playwrighta',
    transport: {
      type: 'stdio',
      command: '/Applications/MarbleOS.app/Contents/MacOS/MarbleOS',
      args: [
        '/Applications/MarbleOS.app/Contents/Resources/app.asar/electron/mcp-wrap-read-only.mjs',
        '/Applications/MarbleOS.app/Contents/Resources/toolchain/bin/npx',
        '@playwright/mcp@latest',
      ],
      env: null,
    },
    startup_timeout_sec: null,
    tool_timeout_sec: 30,
  })

  assert.deepEqual(record, {
    name: 'playwrighta',
    command: 'npx',
    args: ['@playwright/mcp@latest'],
    env: {},
    startupTimeoutSec: null,
    toolTimeoutSec: 30,
    lastUrl: null,
  })
})

test('stores the original Playwright setup while Codex receives the shared URL', () => {
  const record = createManagedPlaywrightMcpRecord(PLAYWRIGHT_INPUT)
  record.lastUrl = 'http://localhost:43199/mcp'

  assert.deepEqual(
    buildManagedPlaywrightMcpConfigInput(record, record.lastUrl),
    {
      name: 'playwrighta',
      transport: 'streamable_http',
      url: 'http://localhost:43199/mcp',
      startupTimeoutSec: 15,
      toolTimeoutSec: 60,
    },
  )
  assert.equal(buildManagedPlaywrightMcpSummary(record).transport.command, 'npx')
  assert.deepEqual(
    normalizeManagedPlaywrightMcpServers({ playwrighta: record }),
    { playwrighta: record },
  )
  assert.equal(
    createManagedPlaywrightMcpRecord({
      ...PLAYWRIGHT_INPUT,
      name: '../outside-profile-root',
    }),
    null,
  )
})

function createFakeChild() {
  const child = new EventEmitter()
  child.stdout = new PassThrough()
  child.stderr = new PassThrough()
  child.stdin = new PassThrough()
  child.exitCode = null
  child.signalCode = null
  child.pid = 2468
  child.stdin.end = () => {
    child.signalCode = 'stdin-close'
    process.nextTick(() => child.emit('close', 0, null))
  }
  child.kill = (signal) => {
    child.signalCode = signal
    process.nextTick(() => child.emit('close', null, signal))
    return true
  }
  return child
}

test('starts one shared HTTP server and stops its guardian process', async () => {
  const child = createFakeChild()
  const profileRoot = path.resolve('profiles')
  const profilePath = path.join(profileRoot, 'playwrighta')
  let spawnCall = null
  const logEntries = []
  const manager = createManagedPlaywrightMcpProcessManager({
    profileRoot,
    guardian: '/app/managed-mcp-process-guardian.mjs',
    resolveLaunch: () => ({ command: '/app/npx', argsPrefix: [] }),
    nodeRuntime: { command: '/app/node', env: { ELECTRON_RUN_AS_NODE: '1' } },
    spawnPath: '/app/toolchain/bin:/usr/bin:/bin',
    cwd: '/app',
    reservePort: async () => 43199,
    makeDirectory: async () => {},
    spawnProcess(command, args, options) {
      spawnCall = { command, args, options }
      process.nextTick(() => {
        child.stderr.write('Listening on http://localhost:43199\n')
      })
      return child
    },
    logger: {
      info: (message, details) => logEntries.push({ message, details }),
      error: (message, details) => logEntries.push({ message, details }),
    },
  })

  const result = await manager.start(createManagedPlaywrightMcpRecord(PLAYWRIGHT_INPUT))

  assert.deepEqual(result, {
    url: 'http://localhost:43199/mcp',
    port: 43199,
  })
  assert.equal(spawnCall.command, '/app/node')
  assert.deepEqual(spawnCall.args, [
    '/app/managed-mcp-process-guardian.mjs',
    '/app/npx',
    '@playwright/mcp@latest',
    '--host',
    '127.0.0.1',
    '--port',
    '43199',
    '--shared-browser-context',
    '--user-data-dir',
    profilePath,
  ])
  assert.equal(manager.hasRunningServers(), true)
  assert.equal(logEntries[0].details.profilePath, profilePath)

  await manager.stopAll()

  assert.equal(child.signalCode, 'stdin-close')
  assert.equal(manager.hasRunningServers(), false)
})

test('uses the bundled runtime PATH and preserves configured environment overrides', async () => {
  const spawnPath = '/app/toolchain/bin:/usr/bin:/bin'
  for (const configuredEnv of [{}, { PATH: '/custom/bin', MCP_SETTING: 'configured' }]) {
    const child = createFakeChild()
    let spawnEnv = null
    const manager = createManagedPlaywrightMcpProcessManager({
      profileRoot: '/profiles',
      guardian: '/app/managed-mcp-process-guardian.mjs',
      resolveLaunch: () => ({ command: '/app/npx', argsPrefix: [] }),
      nodeRuntime: {
        command: '/app/electron',
        env: { ELECTRON_RUN_AS_NODE: '1', MCP_SETTING: 'runtime' },
      },
      spawnPath,
      reservePort: async () => 43199,
      makeDirectory: async () => {},
      spawnProcess(_command, _args, options) {
        spawnEnv = options.env
        process.nextTick(() => child.stderr.write('Listening on http://localhost:43199\n'))
        return child
      },
      logger: { info() {}, error() {} },
    })

    await manager.start(createManagedPlaywrightMcpRecord({
      ...PLAYWRIGHT_INPUT,
      env: configuredEnv,
    }))
    try {
      assert.equal(spawnEnv.PATH, configuredEnv.PATH ?? spawnPath)
      assert.equal(spawnEnv.ELECTRON_RUN_AS_NODE, '1')
      assert.equal(spawnEnv.MCP_SETTING, configuredEnv.MCP_SETTING ?? 'runtime')
    } finally {
      await manager.stopAll()
    }
  }
})
