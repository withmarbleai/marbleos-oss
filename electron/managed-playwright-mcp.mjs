import { spawn } from 'node:child_process'
import fsp from 'node:fs/promises'
import net from 'node:net'
import path from 'node:path'

const PLAYWRIGHT_MCP_PACKAGE_PATTERN = /^@playwright\/mcp(?:@[^\s]+)?$/
const MANAGER_OWNED_OPTIONS = ['--host', '--port']
const DEFAULT_STARTUP_TIMEOUT_SECONDS = 30
const GRACEFUL_STOP_TIMEOUT_MS = 3_000
const FORCE_STOP_TIMEOUT_MS = 2_000

function readText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function readPositiveInteger(value) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(1, Math.floor(value))
    : null
}

function isNpxExecutable(command, args = []) {
  const commandName = path.basename(readText(command)).toLowerCase()
  if (commandName === 'npx' || commandName === 'npx.cmd') {
    return true
  }

  return args.some((arg) => {
    const argName = path.basename(readText(arg)).toLowerCase()
    return argName === 'npx-cli.js'
  })
}

function includesPlaywrightMcpPackage(args) {
  return args.some(
    (arg) => typeof arg === 'string' && PLAYWRIGHT_MCP_PACKAGE_PATTERN.test(arg.trim()),
  )
}

function hasOption(args, optionName) {
  return args.some(
    (arg) =>
      arg === optionName ||
      (typeof arg === 'string' && arg.startsWith(`${optionName}=`)),
  )
}

function readOptionValue(args, optionName) {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === optionName) {
      return typeof args[index + 1] === 'string' ? args[index + 1] : null
    }
    if (typeof arg === 'string' && arg.startsWith(`${optionName}=`)) {
      return arg.slice(optionName.length + 1)
    }
  }
  return null
}

function unwrapReadOnlyWrapper(command, args) {
  if (
    args.length >= 2 &&
    path.basename(readText(args[0])) === 'mcp-wrap-read-only.mjs'
  ) {
    return {
      command: args[1],
      args: args.slice(2),
    }
  }

  return { command, args }
}

function canonicalizeNpxInvocation(command, args) {
  if (!isNpxExecutable(command, args)) {
    return { command, args }
  }

  const npxCliIndex = args.findIndex(
    (arg) => path.basename(readText(arg)).toLowerCase() === 'npx-cli.js',
  )
  return {
    command: 'npx',
    args: npxCliIndex === -1 ? args : args.slice(npxCliIndex + 1),
  }
}

export function isPlaywrightMcpStdioInput(input) {
  if (!input || input.transport !== 'stdio') {
    return false
  }

  const command = readText(input.command)
  const args = Array.isArray(input.args)
    ? input.args.filter((arg) => typeof arg === 'string')
    : []
  const commandName = path.basename(command).toLowerCase()

  if (commandName === 'playwright-mcp' || commandName === 'playwright-mcp.cmd') {
    return true
  }

  return isNpxExecutable(command, args) && includesPlaywrightMcpPackage(args)
}

export function assertManagedPlaywrightMcpArgs(args) {
  const normalizedArgs = Array.isArray(args)
    ? args.filter((arg) => typeof arg === 'string')
    : []

  for (const optionName of MANAGER_OWNED_OPTIONS) {
    if (hasOption(normalizedArgs, optionName)) {
      throw new Error(
        `Marble manages ${optionName} for shared Playwright MCP connections. Remove that option and try again.`,
      )
    }
  }

  if (hasOption(normalizedArgs, '--isolated')) {
    throw new Error(
      'Playwright MCP isolated mode cannot preserve browser login state. Remove --isolated and try again.',
    )
  }

  if (hasOption(normalizedArgs, '--shared-browser-context=false')) {
    throw new Error(
      'Marble requires a shared browser context when it manages Playwright MCP.',
    )
  }
}

export function buildManagedPlaywrightMcpLaunchArgs(args, options) {
  const normalizedArgs = Array.isArray(args)
    ? args.filter((arg) => typeof arg === 'string')
    : []
  assertManagedPlaywrightMcpArgs(normalizedArgs)

  const port = readPositiveInteger(options?.port)
  if (port === null || port > 65_535) {
    throw new Error('Marble could not assign a valid Playwright MCP port.')
  }

  const nextArgs = [
    ...normalizedArgs,
    '--host',
    '127.0.0.1',
    '--port',
    String(port),
  ]

  if (!hasOption(normalizedArgs, '--shared-browser-context')) {
    nextArgs.push('--shared-browser-context')
  }

  const configuredProfilePath = readOptionValue(normalizedArgs, '--user-data-dir')
  const usesExtension = hasOption(normalizedArgs, '--extension')
  if (!configuredProfilePath && !usesExtension) {
    const profilePath = readText(options?.profilePath)
    if (!profilePath) {
      throw new Error('Marble could not resolve the Playwright browser profile directory.')
    }
    nextArgs.push('--user-data-dir', profilePath)
  }

  return nextArgs
}

export function buildManagedPlaywrightMcpConfigInput(record, url) {
  return {
    name: record.name,
    transport: 'streamable_http',
    url,
    startupTimeoutSec: record.startupTimeoutSec,
    toolTimeoutSec: record.toolTimeoutSec,
  }
}

export function buildManagedPlaywrightMcpSummary(record) {
  return {
    name: record.name,
    enabled: true,
    disabled_reason: null,
    transport: {
      type: 'stdio',
      command: record.command,
      args: record.args.length > 0 ? record.args : null,
      env: Object.keys(record.env).length > 0 ? record.env : null,
      env_vars: null,
      cwd: null,
    },
    startup_timeout_sec: record.startupTimeoutSec,
    tool_timeout_sec: record.toolTimeoutSec,
    auth_status: null,
    enabled_tools: null,
    disabled_tools: null,
  }
}

function normalizeEnvironment(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {}
  }
  return Object.fromEntries(
    Object.entries(value).filter(
      ([key, item]) => typeof key === 'string' && typeof item === 'string',
    ),
  )
}

export function normalizeManagedPlaywrightMcpServers(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {}
  }

  const records = {}
  for (const [name, candidate] of Object.entries(value)) {
    if (
      !/^[A-Za-z0-9_-]+$/.test(name) ||
      !candidate ||
      typeof candidate !== 'object' ||
      Array.isArray(candidate)
    ) {
      continue
    }

    const command = readText(candidate.command)
    const args = Array.isArray(candidate.args)
      ? candidate.args.filter((arg) => typeof arg === 'string')
      : []
    if (!command || !isPlaywrightMcpStdioInput({ transport: 'stdio', command, args })) {
      continue
    }

    records[name] = {
      name,
      command,
      args,
      env: normalizeEnvironment(candidate.env),
      startupTimeoutSec: readPositiveInteger(candidate.startupTimeoutSec),
      toolTimeoutSec: readPositiveInteger(candidate.toolTimeoutSec),
      lastUrl: readText(candidate.lastUrl) || null,
    }
  }

  return records
}

export function createManagedPlaywrightMcpRecord(input) {
  if (!isPlaywrightMcpStdioInput(input)) {
    return null
  }

  if (!/^[A-Za-z0-9_-]+$/.test(input.name)) {
    return null
  }

  assertManagedPlaywrightMcpArgs(input.args)
  return {
    name: input.name,
    command: input.command,
    args: Array.isArray(input.args) ? [...input.args] : [],
    env: normalizeEnvironment(input.env),
    startupTimeoutSec: readPositiveInteger(input.startupTimeoutSec),
    toolTimeoutSec: readPositiveInteger(input.toolTimeoutSec),
    lastUrl: null,
  }
}

export function readManagedPlaywrightMcpRecordFromServer(server) {
  if (server?.transport?.type !== 'stdio') {
    return null
  }

  const wrapped = unwrapReadOnlyWrapper(
    server.transport.command,
    Array.isArray(server.transport.args) ? server.transport.args : [],
  )
  const invocation = canonicalizeNpxInvocation(wrapped.command, wrapped.args)
  return createManagedPlaywrightMcpRecord({
    name: server.name,
    transport: 'stdio',
    command: invocation.command,
    args: invocation.args,
    env: server.transport.env,
    startupTimeoutSec: server.startup_timeout_sec,
    toolTimeoutSec: server.tool_timeout_sec,
  })
}

export async function reserveLoopbackPort() {
  const server = net.createServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })
  const address = server.address()
  const port = address && typeof address === 'object' ? address.port : null
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()))
  })
  if (!port) {
    throw new Error('Marble could not reserve a Playwright MCP port.')
  }
  return port
}

function waitForClose(child, timeoutMs) {
  if (child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve(true)
  }
  return new Promise((resolve) => {
    let settled = false
    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true
        resolve(false)
      }
    }, timeoutMs)
    child.once('close', () => {
      if (!settled) {
        settled = true
        clearTimeout(timeout)
        resolve(true)
      }
    })
  })
}

async function stopChild(child) {
  if (child.exitCode !== null || child.signalCode !== null) {
    return
  }
  if (child.stdin && !child.stdin.destroyed) {
    child.stdin.end()
  } else {
    child.kill('SIGTERM')
  }
  if (await waitForClose(child, GRACEFUL_STOP_TIMEOUT_MS)) {
    return
  }
  child.kill('SIGKILL')
  if (!(await waitForClose(child, FORCE_STOP_TIMEOUT_MS))) {
    throw new Error('The managed Playwright MCP process did not stop.')
  }
}

export function createManagedPlaywrightMcpProcessManager(options) {
  const profileRoot = options.profileRoot
  const guardian = options.guardian
  const resolveLaunch = options.resolveLaunch
  const nodeRuntime = options.nodeRuntime
  const spawnProcess = options.spawnProcess || spawn
  const reservePort = options.reservePort || reserveLoopbackPort
  const makeDirectory = options.makeDirectory || fsp.mkdir
  const logger = options.logger || console
  const states = new Map()

  async function start(record) {
    await stop(record.name)

    const port = await reservePort()
    const defaultProfilePath = path.join(profileRoot, record.name)
    const explicitProfilePath = readOptionValue(record.args, '--user-data-dir')
    const usesExtension = hasOption(record.args, '--extension')
    if (!explicitProfilePath && !usesExtension) {
      await makeDirectory(defaultProfilePath, { recursive: true })
    }

    const launch = resolveLaunch(record.command)
    const childArgs = [
      ...launch.argsPrefix,
      ...buildManagedPlaywrightMcpLaunchArgs(record.args, {
        port,
        profilePath: defaultProfilePath,
      }),
    ]
    const child = spawnProcess(
      nodeRuntime.command,
      [guardian, launch.command, ...childArgs],
      {
        cwd: options.cwd,
        env: {
          ...process.env,
          PATH: options.spawnPath,
          ...nodeRuntime.env,
          ...record.env,
        },
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      },
    )
    const url = `http://localhost:${port}/mcp`
    const state = {
      child,
      name: record.name,
      port,
      url,
      ready: false,
      stopping: false,
    }
    states.set(record.name, state)

    let startupOutput = ''
    let stderrTail = ''
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk) => {
      stderrTail = `${stderrTail}${chunk}`.slice(-8_000)
    })

    try {
      await new Promise((resolve, reject) => {
        const startupTimeoutSeconds =
          record.startupTimeoutSec || DEFAULT_STARTUP_TIMEOUT_SECONDS
        const timeout = setTimeout(() => {
          reject(new Error(`Playwright MCP did not start within ${startupTimeoutSeconds} seconds.`))
        }, startupTimeoutSeconds * 1000)

        const finish = (callback) => {
          clearTimeout(timeout)
          child.stdout.off('data', handleStartupOutput)
          child.stderr.off('data', handleStartupOutput)
          child.off('error', handleError)
          child.off('close', handleClose)
          callback()
        }
        const handleStartupOutput = (chunk) => {
          startupOutput = `${startupOutput}${chunk}`.slice(-8_000)
          if (startupOutput.includes(`Listening on http://localhost:${port}`)) {
            finish(resolve)
          }
        }
        const handleError = (error) => finish(() => reject(error))
        const handleClose = (exitCode, signal) => {
          const detail = stderrTail.trim()
          finish(() =>
            reject(
              new Error(
                detail ||
                  `Playwright MCP stopped before startup completed (exit ${exitCode ?? 'unknown'}, signal ${signal ?? 'none'}).`,
              ),
            ),
          )
        }

        child.stdout.on('data', handleStartupOutput)
        child.stderr.on('data', handleStartupOutput)
        child.once('error', handleError)
        child.once('close', handleClose)
      })
    } catch (error) {
      states.delete(record.name)
      await stopChild(child).catch(() => {})
      throw error
    }

    state.ready = true
    child.once('close', (exitCode, signal) => {
      if (states.get(record.name) === state) {
        states.delete(record.name)
        if (!state.stopping) {
          logger.error('[playwright-mcp] managed server stopped unexpectedly.', {
            name: record.name,
            exitCode: exitCode ?? null,
            signal: signal ?? null,
            stderr: stderrTail.trim() || null,
          })
        }
      }
    })
    logger.info('[playwright-mcp] managed server started.', {
      name: record.name,
      pid: child.pid,
      port,
      profilePath: explicitProfilePath || (usesExtension ? null : defaultProfilePath),
    })

    return { url, port }
  }

  async function stop(name) {
    const state = states.get(name)
    if (!state) {
      return false
    }
    state.stopping = true
    try {
      await stopChild(state.child)
    } catch (error) {
      state.stopping = false
      throw error
    }
    if (states.get(name) === state) {
      states.delete(name)
    }
    logger.info('[playwright-mcp] managed server stopped.', { name })
    return true
  }

  async function stopAll() {
    const names = [...states.keys()]
    await Promise.all(names.map((name) => stop(name)))
  }

  return {
    hasRunningServers: () => states.size > 0,
    start,
    stop,
    stopAll,
  }
}
