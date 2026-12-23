import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { constants as fsConstants } from 'node:fs'
import fsp from 'node:fs/promises'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

import { _electron as electron } from 'playwright'
import runtimeVersions from '../../shared/runtime-versions.cjs'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const execFileAsync = promisify(execFile)
const { CODEX_RUNTIME_VERSION } = runtimeVersions

export const APP_ROOT = path.resolve(__dirname, '..', '..')
export const VITE_BIN_PATH = path.join(APP_ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
export const UI_TIMEOUT_MS = 60_000
export const POLL_INTERVAL_MS = 500

// Keep display and OS startup settings without inheriting credentials,
// provider overrides, or a developer's Codex home.
export function isolatedDesktopEnv(tempRoot) {
  const env = {}
  for (const name of [
    'PATH', 'SystemRoot', 'ComSpec', 'PATHEXT', 'LANG', 'LC_ALL', 'TZ',
    'DISPLAY', 'WAYLAND_DISPLAY', 'XAUTHORITY', 'XDG_RUNTIME_DIR',
    'DBUS_SESSION_BUS_ADDRESS', 'TEMP', 'TMP', 'TMPDIR',
  ]) {
    if (process.env[name]) env[name] = process.env[name]
  }
  return {
    ...env,
    HOME: process.platform === 'darwin' ? os.homedir() : tempRoot,
    USERPROFILE: tempRoot,
    APPDATA: path.join(tempRoot, 'AppData', 'Roaming'),
    LOCALAPPDATA: path.join(tempRoot, 'AppData', 'Local'),
    // macOS resolves the login keychain through HOME. Isolate app data
    // and the bundled runtime without changing the system keychain path.
    MARBLEOS_USER_DATA_DIR: path.join(tempRoot, 'user-data'),
    MARBLEOS_CODEX_HOME: path.join(tempRoot, 'codex-home'),
  }
}

export function buildPackagedE2EBundleIdentifier(tempRoot) {
  const suffix = path
    .basename(tempRoot)
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
  assert.ok(suffix, 'Packaged Electron E2E requires a unique bundle suffix.')
  return `ai.withmarble.marbleos.e2e.${suffix}`
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function getFreePort() {
  const server = net.createServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : null
  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error)
        return
      }
      resolve()
    })
  })
  assert.equal(typeof port, 'number')
  return port
}

async function waitForTcpPort(port, timeoutMs) {
  const startedAt = Date.now()
  let lastError = null

  while (Date.now() - startedAt < timeoutMs) {
    try {
      await new Promise((resolve, reject) => {
        const socket = net.createConnection({ host: '127.0.0.1', port })
        socket.once('connect', () => {
          socket.destroy()
          resolve()
        })
        socket.once('error', reject)
      })
      return
    } catch (error) {
      lastError = error
      await sleep(200)
    }
  }

  throw new Error(
    `Timed out waiting for Vite on port ${port}: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`,
  )
}

function trackChildOutput(child, label) {
  const lines = []
  const append = (chunk) => {
    for (const line of chunk.toString('utf8').split(/\r?\n/)) {
      if (!line.trim()) {
        continue
      }
      lines.push(`[${label}] ${line}`)
      if (lines.length > 80) {
        lines.shift()
      }
    }
  }

  child.stdout?.on('data', append)
  child.stderr?.on('data', append)
  return lines
}

export async function startVite({ port, envDir, env = {} }) {
  const child = spawn(
    process.execPath,
    [
      VITE_BIN_PATH,
      '--host',
      '127.0.0.1',
      '--port',
      String(port),
      '--strictPort',
    ],
    {
      cwd: APP_ROOT,
      env: {
        ...isolatedDesktopEnv(path.dirname(envDir)),
        ...env,
        MARBLEOS_VITE_ENV_DIR: envDir,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  const output = trackChildOutput(child, 'vite')

  child.once('exit', (code, signal) => {
    if (code !== null && code !== 0) {
      output.push(`[vite] exited with code ${code}`)
      return
    }
    if (signal) {
      output.push(`[vite] exited from signal ${signal}`)
    }
  })

  await waitForTcpPort(port, UI_TIMEOUT_MS)

  return {
    child,
    output,
    stop: async () => {
      if (child.exitCode !== null || child.signalCode !== null) {
        return
      }
      child.kill('SIGTERM')
      await Promise.race([
        new Promise((resolve) => child.once('exit', resolve)),
        sleep(5000).then(() => {
          if (child.exitCode === null && child.signalCode === null) {
            child.kill('SIGKILL')
          }
        }),
      ])
    },
  }
}

function jsTemplateLiteralJson(value) {
  return JSON.stringify(value).replace(/`/g, '\\`').replace(/\$\{/g, '\\${')
}

function nonNegativeInteger(value) {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0
}

export async function createFakeCodexBinary(
  tempRoot,
  {
    appServerLogPath = '',
    completeTurn = false,
    completionText = '',
    completionStartDelayMs = 0,
    completionChunkIntervalMs = 0,
    completionChunkSize = 0,
    mismatchedTurnStartIds = false,
  } = {},
) {
  const binDirectory = path.join(tempRoot, 'bin')
  await fsp.mkdir(binDirectory, { recursive: true })
  const scriptPath = path.join(binDirectory, 'fake-codex.mjs')
  const binaryPath = path.join(
    binDirectory,
    process.platform === 'win32' ? 'codex.cmd' : 'codex',
  )
  const fakeCodexSource = `#!/usr/bin/env node
  import fsp from 'node:fs/promises'
  import readline from 'node:readline'
  import process from 'node:process'
  import { createHash, randomUUID } from 'node:crypto'

const args = process.argv.slice(2)
const configuredLogPath = ${jsTemplateLiteralJson(appServerLogPath)}
const configuredCompleteTurn = ${completeTurn ? 'true' : 'false'}
const configuredOutputText = ${jsTemplateLiteralJson(completionText)}
const configuredCompletionStartDelayMs = ${nonNegativeInteger(completionStartDelayMs)}
const configuredCompletionChunkIntervalMs = ${nonNegativeInteger(completionChunkIntervalMs)}
const configuredCompletionChunkSize = ${nonNegativeInteger(completionChunkSize)}
const configuredMismatchedTurnStartIds = ${mismatchedTurnStartIds ? 'true' : 'false'}
const logPath = process.env.MARBLEOS_E2E_FAKE_CODEX_APP_SERVER_LOG || configuredLogPath
const completeTurn =
  process.env.MARBLEOS_E2E_FAKE_CODEX_COMPLETE_TURN === '1' || configuredCompleteTurn
const completionText =
  (process.env.MARBLEOS_E2E_FAKE_CODEX_OUTPUT_TEXT || configuredOutputText).trim() ||
  'Marble e2e fake Codex completed the task.'
const FAKE_CODEX_VERSION = ${jsTemplateLiteralJson(CODEX_RUNTIME_VERSION)}
const DATA_URL_PATTERN = /^data:(image\\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i

function nowIso() {
  return new Date().toISOString()
}

function nowSeconds() {
  return Math.floor(Date.now() / 1000)
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function writeLog(entry) {
  if (!logPath) return
  await fsp.appendFile(logPath, JSON.stringify({ timestamp: nowIso(), ...entry }) + '\\n')
}

function imageDigest(dataUrl) {
  const normalized = typeof dataUrl === 'string' ? dataUrl.trim() : ''
  const match = normalized.match(DATA_URL_PATTERN)
  if (!match) return null
  return createHash('sha256').update(Buffer.from(match[2], 'base64')).digest('hex')
}

function imageByteSize(dataUrl) {
  const normalized = typeof dataUrl === 'string' ? dataUrl.trim() : ''
  const match = normalized.match(DATA_URL_PATTERN)
  if (!match) return null
  return Buffer.from(match[2], 'base64').length
}

function summarizeInput(input) {
  const parts = Array.isArray(input) ? input : []
  const textParts = parts.filter((part) => part?.type === 'text')
  const imageParts = parts.filter((part) => part?.type === 'image')
  const text = textParts
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join('\\n')

  return {
    inputPartCount: parts.length,
    textPartCount: textParts.length,
    imagePartCount: imageParts.length,
    textLength: text.length,
    imageDigests: imageParts.map((part) => imageDigest(part.url)),
    imageByteSizes: imageParts.map((part) => imageByteSize(part.url)),
  }
}

function send(message) {
  process.stdout.write(JSON.stringify(message) + '\\n')
  }

  async function sendDeterministicCompletion({ threadId, turnId }) {
  if (!completeTurn) return

  if (!threadId) {
    await writeLog({ event: 'turn.completion-skipped', reason: 'missing-thread-id', turnId })
    return
  }

  const itemId = 'fake-agent-message-' + randomUUID()
  if (configuredCompletionStartDelayMs > 0) {
    await sleep(configuredCompletionStartDelayMs)
  }
  send({
    method: 'item/started',
    params: {
      threadId,
      item: { id: itemId, type: 'agentMessage', text: '', phase: 'answer' },
    },
  })
  const chunks = configuredCompletionChunkSize > 0
    ? Array.from(
        { length: Math.ceil(completionText.length / configuredCompletionChunkSize) },
        (_, index) => completionText.slice(
          index * configuredCompletionChunkSize,
          (index + 1) * configuredCompletionChunkSize,
        ),
      )
    : [completionText]

  for (let index = 0; index < chunks.length; index += 1) {
    send({
      method: 'item/agentMessage/delta',
      params: { threadId, itemId, delta: chunks[index] },
    })
    if (index === 0) {
      await writeLog({
        event: 'turn.first-delta',
        threadId,
        turnId,
        chunkCount: chunks.length,
        chunkSize: configuredCompletionChunkSize,
      })
    }
    if (configuredCompletionChunkIntervalMs > 0 && index < chunks.length - 1) {
      await sleep(configuredCompletionChunkIntervalMs)
    }
  }
  send({
    method: 'item/completed',
    params: {
      threadId,
      item: {
        id: itemId,
        type: 'agentMessage',
        text: completionText,
        phase: 'answer',
      },
    },
  })
  send({
    method: 'turn/completed',
    params: {
      threadId,
      turn: { id: turnId, status: 'completed' },
    },
  })
  await writeLog({
    event: 'turn.completed',
    threadId,
    turnId,
    outputTextLength: completionText.length,
  })
  }

  function buildFakeTurn(id, status = 'inProgress') {
  return {
    id,
    items: [],
    itemsView: 'full',
    status,
    error: null,
    startedAt: nowSeconds(),
    completedAt: null,
    durationMs: null,
  }
  }

  function buildFakeThread(id) {
  const now = nowSeconds()
  return {
    id,
    sessionId: id,
    forkedFromId: null,
    parentThreadId: null,
    preview: '',
    ephemeral: false,
    modelProvider: 'openai',
    createdAt: now,
    updatedAt: now,
    recencyAt: null,
    status: { type: 'idle' },
    path: null,
    cwd: process.cwd(),
    cliVersion: FAKE_CODEX_VERSION,
    source: 'appServer',
    threadSource: null,
    agentNickname: null,
    agentRole: null,
    gitInfo: null,
    name: null,
    turns: [],
  }
  }

  function buildFakeSandbox() {
  return {
    type: 'readOnly',
    networkAccess: false,
  }
  }

  function buildFakeThreadResponse(id) {
  return {
    thread: buildFakeThread(id),
    model: 'gpt-6-astra',
    modelProvider: 'openai',
    serviceTier: null,
    cwd: process.cwd(),
    runtimeWorkspaceRoots: [process.cwd()],
    instructionSources: [],
    approvalPolicy: 'never',
    approvalsReviewer: 'user',
    sandbox: buildFakeSandbox(),
    activePermissionProfile: null,
    reasoningEffort: null,
    multiAgentMode: 'explicitRequestOnly',
  }
  }

  async function handleLogin() {
  process.stdin.on('data', () => {})
  process.stdin.on('end', () => process.exit(0))
  process.stdin.resume()
  }

  if (args.includes('--version')) {
  console.log('codex-cli ' + FAKE_CODEX_VERSION)
  process.exit(0)
  }

  if (args.includes('mcp') && args.includes('list') && args.includes('--json')) {
  console.log('[]')
  process.exit(0)
  } else if (args[0] === 'debug' && args[1] === 'models') {
  console.log(JSON.stringify({ models: [{ slug: 'gpt-6-astra' }] }))
  process.exit(0)
  } else if (args.includes('login') && args.includes('--with-api-key')) {
  await handleLogin()
  } else if (!args.includes('app-server')) {
  console.error('fake codex received an unsupported command')
  process.exit(1)
  } else {
  await writeLog({ event: 'app-server.started', args })
  const rl = readline.createInterface({ input: process.stdin })

  rl.on('line', async (line) => {
    if (!line.trim()) return

    let message = null
    try {
      message = JSON.parse(line)
    } catch (error) {
      await writeLog({
        event: 'invalid-json',
        line,
        message: error instanceof Error ? error.message : String(error),
      })
      return
    }

    const method = typeof message.method === 'string' ? message.method : ''
    const id = message.id
    await writeLog({
      event: 'request',
      method,
      id: typeof id === 'number' ? id : null,
      model:
        typeof message.params?.model === 'string'
          ? message.params.model
          : null,
      paramsSummary:
        method === 'turn/start'
          ? summarizeInput(message.params?.input)
          : {
              keys:
                message.params && typeof message.params === 'object'
                  ? Object.keys(message.params).sort()
                  : [],
            },
    })

    if (typeof id !== 'number') {
      return
    }

    if (method === 'initialize') {
      send({
        id,
        result: {
          userAgent: 'fake-codex/' + FAKE_CODEX_VERSION,
          codexHome: process.env.CODEX_HOME || process.cwd(),
          platformFamily: process.platform === 'win32' ? 'windows' : 'unix',
          platformOs:
            process.platform === 'darwin'
              ? 'macos'
              : process.platform === 'win32'
                ? 'windows'
                : 'linux',
        },
      })
      return
    }

    if (method === 'account/read') {
      send({
        id,
        result: {
          account: { type: 'apiKey' },
          requiresOpenaiAuth: false,
        },
      })
      return
    }

    if (method === 'thread/start') {
      send({ id, result: buildFakeThreadResponse('fake-thread-' + randomUUID()) })
      return
    }

    if (method === 'thread/resume') {
      const threadId =
        typeof message.params?.threadId === 'string' && message.params.threadId.trim()
          ? message.params.threadId.trim()
          : 'fake-thread-' + randomUUID()
      send({ id, result: buildFakeThreadResponse(threadId) })
      return
    }

    if (method === 'turn/start') {
      const responseTurnId = 'fake-turn-' + randomUUID()
      const activeTurnId = configuredMismatchedTurnStartIds
        ? 'fake-active-turn-' + randomUUID()
        : responseTurnId
      const threadId =
        typeof message.params?.threadId === 'string' && message.params.threadId.trim()
          ? message.params.threadId.trim()
          : null
      send({ id, result: { turn: buildFakeTurn(responseTurnId) } })
      send({
        method: 'turn/started',
        params: {
          turn: buildFakeTurn(activeTurnId),
          threadId,
        },
      })
      await sendDeterministicCompletion({ threadId, turnId: activeTurnId })
      return
    }

    if (method === 'turn/interrupt') {
      send({ id, result: {} })
      return
    }

    send({ id, result: {} })
  })
  }
`
  await fsp.writeFile(scriptPath, fakeCodexSource, { mode: 0o755 })
  await fsp.chmod(scriptPath, 0o755)

  const script =
    process.platform === 'win32'
      ? `@echo off\r\n"${process.execPath}" "${scriptPath}" %*\r\n`
      : `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(scriptPath)} "$@"\n`

  await fsp.writeFile(binaryPath, script, { mode: 0o755 })
  await fsp.chmod(binaryPath, 0o755)
  return binaryPath
}

async function preparePackagedElectronApp({
  sourceAppPath,
  tempRoot,
  fakeCodexPath,
  preservePackagedSignature,
}) {
  assert.equal(
    process.platform,
    'darwin',
    'Packaged Electron E2E launch currently supports macOS .app bundles only.',
  )
  assert.equal(
    path.extname(sourceAppPath),
    '.app',
    `Packaged Electron E2E launch requires a .app path, received ${sourceAppPath}.`,
  )

  const sourceStats = await fsp.stat(sourceAppPath)
  assert.equal(
    sourceStats.isDirectory(),
    true,
    `Packaged Electron E2E app is not a directory: ${sourceAppPath}`,
  )
  if (preservePackagedSignature) {
    const { stdout } = await execFileAsync('/usr/bin/plutil', [
      '-extract', 'CFBundleIdentifier', 'raw', '-o', '-',
      path.join(sourceAppPath, 'Contents', 'Info.plist'),
    ])
    const executablePath = path.join(sourceAppPath, 'Contents', 'MacOS', path.basename(sourceAppPath, '.app'))
    await fsp.access(executablePath)
    return {
      appPath: sourceAppPath,
      bundleIdentifier: stdout.trim(),
      executablePath,
      signingIdentity: null,
    }
  }
  const appCopyRoot = path.join(tempRoot, 'packaged-app')
  const appCopyPath = path.join(appCopyRoot, path.basename(sourceAppPath))
  await fsp.mkdir(appCopyRoot, { recursive: true })
  await fsp.cp(sourceAppPath, appCopyPath, {
    recursive: true,
    errorOnExist: true,
    force: false,
    mode: fsConstants.COPYFILE_FICLONE,
    preserveTimestamps: true,
    verbatimSymlinks: true,
  })

  const bundleIdentifier = buildPackagedE2EBundleIdentifier(tempRoot)
  await execFileAsync('/usr/bin/plutil', [
    '-replace',
    'CFBundleIdentifier',
    '-string',
    bundleIdentifier,
    path.join(appCopyPath, 'Contents', 'Info.plist'),
  ])

  const executableName = path.basename(appCopyPath, '.app')
  const executablePath = path.join(
    appCopyPath,
    'Contents',
    'MacOS',
    executableName,
  )
  await fsp.access(executablePath)

  const bundledCodexPath = path.join(
    appCopyPath,
    'Contents',
    'Resources',
    'bin',
    'codex',
  )
  await fsp.copyFile(fakeCodexPath, bundledCodexPath)
  await fsp.chmod(bundledCodexPath, 0o755)

  const { signMacAppForLocalE2E } = await import('../../scripts/mac-local-e2e-signing.mjs')
  const signingIdentity = await signMacAppForLocalE2E(appCopyPath, {
    ignoredPaths: [bundledCodexPath],
  })

  return {
    appPath: appCopyPath,
    bundleIdentifier,
    executablePath,
    signingIdentity: signingIdentity.name,
  }
}

export async function launchIsolatedElectronApp({
  tempPrefix,
  appArgs = [],
  electronEnv = {},
  fakeCodexOptions = {},
  packagedAppPath = null,
  preservePackagedSignature = false,
  prepareUserData = null,
  useBuiltRenderer = false,
  viteEnv = {},
  timeoutMs = UI_TIMEOUT_MS,
}) {
  const tempRoot = await fsp.mkdtemp(path.join(os.tmpdir(), tempPrefix))
  const desktopEnv = isolatedDesktopEnv(tempRoot)
  const userDataDir = desktopEnv.MARBLEOS_USER_DATA_DIR
  const emptyEnvDir = path.join(tempRoot, 'empty-vite-env')
  await fsp.mkdir(userDataDir, { recursive: true })
  await fsp.mkdir(emptyEnvDir, { recursive: true })
  if (typeof prepareUserData === 'function') {
    await prepareUserData({ tempRoot, userDataDir })
  }

  const fakeCodexAppServerLogPath = path.join(tempRoot, 'fake-codex-app-server.jsonl')
  let fakeCodexCompletionText = ''
  if (typeof fakeCodexOptions.completionText === 'string') {
    fakeCodexCompletionText = fakeCodexOptions.completionText
  } else if (typeof electronEnv.MARBLEOS_E2E_FAKE_CODEX_OUTPUT_TEXT === 'string') {
    fakeCodexCompletionText = electronEnv.MARBLEOS_E2E_FAKE_CODEX_OUTPUT_TEXT
  }

  const fakeCodexPath = await createFakeCodexBinary(tempRoot, {
    appServerLogPath: fakeCodexAppServerLogPath,
    completeTurn:
      fakeCodexOptions.completeTurn === true ||
      electronEnv.MARBLEOS_E2E_FAKE_CODEX_COMPLETE_TURN === '1',
    completionText: fakeCodexCompletionText,
    completionStartDelayMs: fakeCodexOptions.completionStartDelayMs,
    completionChunkIntervalMs: fakeCodexOptions.completionChunkIntervalMs,
    completionChunkSize: fakeCodexOptions.completionChunkSize,
    mismatchedTurnStartIds:
      fakeCodexOptions.mismatchedTurnStartIds === true,
  })
  const preparedPackagedApp = packagedAppPath
    ? await preparePackagedElectronApp({
        sourceAppPath: path.resolve(packagedAppPath),
        tempRoot,
        fakeCodexPath,
        preservePackagedSignature,
      })
    : null
  const port = useBuiltRenderer || preparedPackagedApp ? null : await getFreePort()
  const rendererUrl = port === null ? null : `http://127.0.0.1:${port}`
  const testStartedAt = new Date(Date.now() - 1000).toISOString()
  const vite = useBuiltRenderer
    || preparedPackagedApp
    ? null
    : await startVite({ port, envDir: emptyEnvDir, env: viteEnv })
  const electronApp = await electron.launch({
    executablePath:
      preparedPackagedApp?.executablePath ?? process.env.ELECTRON_EXECUTABLE_PATH,
    args: preparedPackagedApp ? appArgs : [APP_ROOT, ...appArgs],
    cwd: preparedPackagedApp
      ? path.dirname(preparedPackagedApp.executablePath)
      : APP_ROOT,
    env: {
      ...desktopEnv,
      ELECTRON_RENDERER_URL: rendererUrl ?? '',
      MARBLEOS_CODEX_PATH: fakeCodexPath,
      MARBLEOS_E2E_FAKE_CODEX_APP_SERVER_LOG: fakeCodexAppServerLogPath,
      ...electronEnv,
    },
    timeout: timeoutMs,
  })
  const page = await electronApp.firstWindow({ timeout: timeoutMs })
  page.setDefaultTimeout(timeoutMs)
  await waitForMarbleApi(page)
  const dismissSetup = await page.evaluate(() => {
    const key = 'marbleos:desktop:apify-setup-dismissed:v1'
    if (localStorage.getItem(key) === '1') return false
    localStorage.setItem(key, '1')
    return true
  })
  if (dismissSetup) await page.reload({ waitUntil: 'domcontentloaded' })
  const runtimeMetadata = await electronApp.evaluate(({ app, safeStorage }) => ({
    appName: app.getName(),
    appVersion: app.getVersion(),
    isPackaged: app.isPackaged,
    safeStorageAvailable: safeStorage.isEncryptionAvailable(),
  }))

  return {
    tempRoot,
    userDataDir,
    emptyEnvDir,
    fakeCodexPath,
    fakeCodexAppServerLogPath,
    packagedAppPath: preparedPackagedApp?.appPath ?? null,
    packagedAppBundleIdentifier:
      preparedPackagedApp?.bundleIdentifier ?? null,
    packagedAppSigningIdentity:
      preparedPackagedApp?.signingIdentity ?? null,
    port,
    rendererUrl,
    runtimeMetadata,
    testStartedAt,
    vite,
    electronApp,
    page,
    workflowLogPath: path.join(userDataDir, 'logs', 'workflow-llm.log'),
    mainLogPath: path.join(userDataDir, 'logs', 'main.log'),
    rendererLogPath: path.join(userDataDir, 'logs', 'renderer.log'),
  }
}

export async function closeIsolatedElectronApp(session) {
  if (!session) {
    return
  }

  if (session.electronApp) {
    await session.electronApp.close().catch(() => {})
  }
  if (session.vite) {
    await session.vite.stop()
  }
}

export async function readJsonl(filePath, sinceIso) {
  let text = ''
  try {
    text = await fsp.readFile(filePath, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return []
    }
    throw error
  }

  const sinceMs = Date.parse(sinceIso)
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .flatMap((line) => {
      try {
        return [JSON.parse(line)]
      } catch {
        return []
      }
    })
    .filter((entry) => {
      const timestampMs = Date.parse(entry?.timestamp)
      return Number.isFinite(timestampMs) && timestampMs >= sinceMs
    })
}

export async function waitForLogEntry({
  filePath,
  sinceIso,
  timeoutMs,
  description,
  predicate,
}) {
  const startedAt = Date.now()
  let entries = []

  while (Date.now() - startedAt < timeoutMs) {
    entries = await readJsonl(filePath, sinceIso)
    const match = entries.find(predicate)
    if (match) {
      return match
    }
    await sleep(POLL_INTERVAL_MS)
  }

  throw new Error(
    `Timed out waiting for log entry: ${description}. Read ${entries.length} entries from ${filePath}.`,
  )
}

export function firstMainLogArg(entry) {
  return Array.isArray(entry?.args) ? entry.args[0] : null
}

export function secondMainLogArg(entry) {
  const value = Array.isArray(entry?.args) ? entry.args[1] : null
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
}

export function mainLogMessageIs(entry, message) {
  return firstMainLogArg(entry) === message || String(entry?.message ?? '').includes(message)
}

export async function waitForMarbleApi(page) {
  await page.waitForFunction(
    () =>
      Boolean(
        window.marble &&
          typeof window.marble.getBootstrap === 'function' &&
          typeof window.marble.createFreshWorkspace === 'function',
      ),
    undefined,
    { timeout: UI_TIMEOUT_MS },
  )
}

export async function configureFakeCodex(session) {
  assert.ok(session.fakeCodexPath)
  // Helpers use main-process fetch directly, outside the fake Codex binary.
  // Keep the local tool bridge available but never send fixture data upstream.
  await session.electronApp.evaluate(() => {
    const originalFetch = globalThis.fetch
    globalThis.fetch = async (input, options) => {
      const url = new URL(input instanceof Request ? input.url : input)
      if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
        throw new Error('External fetch blocked in fake Codex test: ' + url.hostname)
      }
      return originalFetch(input, options)
    }
  })
  await session.page.evaluate(() => window.marble.configureAiConnection({
    providerId: 'openai',
    apiKey: 'e2e-fake-codex-only',
  }))
}
