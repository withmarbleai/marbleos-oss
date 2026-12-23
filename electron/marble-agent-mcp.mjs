import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'

import { marbleInvokeContracts } from './ipc-contracts.mjs'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const APP_ROOT = path.resolve(__dirname, '..')
const DEFAULT_ELECTRON_BINARY = path.join(
  APP_ROOT,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'electron.cmd' : 'electron',
)
const AGENT_TOKEN_FILE_PATH = path.join(os.homedir(), '.marbleos', 'agent-token')
const LOG_LIMIT = 4_000

function formatJsonPreview(value) {
  const json = JSON.stringify(value, null, 2)
  return json.length > 12_000 ? `${json.slice(0, 12_000)}\n...` : json
}

function formatToolResult(result) {
  if (result === null || typeof result === 'undefined') {
    return 'ok'
  }

  if (typeof result === 'string') {
    return result
  }

  return formatJsonPreview(result)
}

function toolResponse(result) {
  const response = {
    content: [{ type: 'text', text: formatToolResult(result) }],
  }

  if (result && typeof result === 'object' && !Array.isArray(result)) {
    response.structuredContent = result
  }

  return response
}

function createSocketPath() {
  if (process.platform === 'win32') {
    return `\\\\.\\pipe\\marbleos-agent-${process.pid}-${Date.now()}`
  }

  return path.join(os.tmpdir(), `marbleos-agent-${process.pid}-${Date.now()}.sock`)
}

function resolvePackagedExecutable(appPath) {
  if (process.platform === 'darwin' && appPath.endsWith('.app')) {
    const appName = path.basename(appPath, '.app')
    return path.join(appPath, 'Contents', 'MacOS', appName)
  }

  return appPath
}

function resolveLaunchCommand(command) {
  if (!command) {
    return DEFAULT_ELECTRON_BINARY
  }

  const trimmed = command.trim()
  if (!trimmed) {
    throw new Error('command must not be empty.')
  }

  if (trimmed.endsWith('.app')) {
    return resolvePackagedExecutable(path.resolve(trimmed))
  }

  if (trimmed.includes(path.sep) || (process.platform === 'win32' && trimmed.includes('\\'))) {
    return path.resolve(trimmed)
  }

  return trimmed
}

function createAgentClient(socketPath, token) {
  const socket = net.createConnection(socketPath)
  const pending = new Map()
  let nextId = 1
  let buffer = ''

  socket.setEncoding('utf8')

  socket.on('data', (chunk) => {
    buffer += chunk

    while (true) {
      const lineBreakIndex = buffer.indexOf('\n')
      if (lineBreakIndex === -1) {
        break
      }

      const line = buffer.slice(0, lineBreakIndex).trim()
      buffer = buffer.slice(lineBreakIndex + 1)

      if (!line) {
        continue
      }

      let message
      try {
        message = JSON.parse(line)
      } catch {
        continue
      }

      const resolver = pending.get(message.id)
      if (!resolver) {
        continue
      }

      pending.delete(message.id)
      if (message.error) {
        resolver.reject(new Error(message.error.message || 'Unknown agent error.'))
      } else {
        resolver.resolve(message.result)
      }
    }
  })

  socket.on('error', (error) => {
    for (const resolver of pending.values()) {
      resolver.reject(error)
    }
    pending.clear()
  })

  socket.on('close', () => {
    for (const resolver of pending.values()) {
      resolver.reject(new Error('Agent socket closed.'))
    }
    pending.clear()
  })

  return {
    async call(method, params) {
      const id = nextId++
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject })
        socket.write(`${JSON.stringify({ id, token, method, params })}\n`)
      })
    },
    close() {
      socket.destroy()
    },
  }
}

const state = {
  child: null,
  client: null,
  socketPath: null,
  token: null,
  logs: [],
}

function appendLog(line) {
  if (!line) {
    return
  }

  state.logs.push(line)
  if (state.logs.length > LOG_LIMIT) {
    state.logs.splice(0, state.logs.length - LOG_LIMIT)
  }
}

function attachChildLogs(child) {
  child.stdout?.on('data', (chunk) => {
    for (const line of chunk.toString('utf8').split(/\r?\n/)) {
      appendLog(`[stdout] ${line}`)
    }
  })

  child.stderr?.on('data', (chunk) => {
    for (const line of chunk.toString('utf8').split(/\r?\n/)) {
      appendLog(`[stderr] ${line}`)
    }
  })
}

async function closeRunningApp() {
  state.client?.close()
  state.client = null

  if (!state.child) {
    return { closed: false }
  }

  const child = state.child
  state.child = null

  await new Promise((resolve) => {
    const timeout = setTimeout(() => {
      child.kill('SIGKILL')
    }, 5_000)

    child.once('exit', () => {
      clearTimeout(timeout)
      resolve()
    })

    child.kill('SIGTERM')
  })

  if (state.socketPath && process.platform !== 'win32') {
    fs.rmSync(state.socketPath, { force: true })
  }

  state.socketPath = null
  state.token = null
  return { closed: true }
}

async function waitForAgentConnection(timeoutMs) {
  const deadline = Date.now() + timeoutMs
  let lastError = null

  while (Date.now() < deadline) {
    try {
      const client = createAgentClient(state.socketPath, state.token)
      await client.call('ping')
      state.client = client
      return
    } catch (error) {
      lastError = error
      state.client?.close()
      state.client = null
      await new Promise((resolve) => setTimeout(resolve, 150))
    }
  }

  throw lastError || new Error('Timed out connecting to MarbleOS agent mode.')
}

async function ensureClient() {
  if (state.client) {
    return state.client
  }

  throw new Error('MarbleOS is not running. Call app_launch first.')
}

async function launchApp(input = {}) {
  if (state.child) {
    if (input.restart !== true) {
      throw new Error('MarbleOS is already running. Pass restart=true or close it first.')
    }

    await closeRunningApp()
  }

  state.logs = []
  state.socketPath = createSocketPath()
  state.token = input.token || randomUUID()
  fs.mkdirSync(path.dirname(AGENT_TOKEN_FILE_PATH), { recursive: true })
  fs.writeFileSync(AGENT_TOKEN_FILE_PATH, `${state.token}\n`, 'utf8')

  const timeoutMs =
    typeof input.timeoutMs === 'number' && Number.isFinite(input.timeoutMs)
      ? Math.max(1_000, input.timeoutMs)
      : 20_000
  const cwd = input.cwd ? path.resolve(input.cwd) : APP_ROOT
  const env = {
    ...process.env,
    ...(input.env && typeof input.env === 'object' ? input.env : {}),
  }

  if (typeof input.rendererUrl === 'string' && input.rendererUrl.trim()) {
    env.ELECTRON_RENDERER_URL = input.rendererUrl.trim()
  }

  const usesElectronCli = !input.command
  const command = resolveLaunchCommand(input.command)
  const args = Array.isArray(input.args)
    ? input.args
    : usesElectronCli
      ? [
          '.',
          '--agent-mode',
          `--agent-socket=${state.socketPath}`,
          `--agent-token=${state.token}`,
        ]
      : [
          '--agent-mode',
          `--agent-socket=${state.socketPath}`,
          `--agent-token=${state.token}`,
        ]

  const child = spawn(command, args, {
    cwd,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })

  state.child = child
  attachChildLogs(child)

  child.once('exit', (code, signal) => {
    appendLog(`[process] exited code=${code ?? 'null'} signal=${signal ?? 'null'}`)
    state.child = null
    state.client?.close()
    state.client = null
  })

  await waitForAgentConnection(timeoutMs)

  return {
    pid: child.pid,
    socketPath: state.socketPath,
    cwd,
  }
}

const server = new McpServer({
  name: 'marble',
  version: '0.1.0',
})

server.registerTool(
  'app_launch',
  {
    title: 'Launch MarbleOS',
    description: 'Launch MarbleOS in agent mode and connect to its local control socket.',
    inputSchema: {
      command: z.string().optional(),
      args: z.array(z.string()).optional(),
      cwd: z.string().optional(),
      env: z.record(z.string(), z.string()).optional(),
      rendererUrl: z.string().optional(),
      timeoutMs: z.number().optional(),
      restart: z.boolean().optional(),
      token: z.string().optional(),
    },
  },
  async (input) => toolResponse(await launchApp(input)),
)

server.registerTool(
  'app_close',
  {
    title: 'Close MarbleOS',
    description: 'Close the running MarbleOS app launched by this MCP server.',
    inputSchema: {},
  },
  async () => toolResponse(await closeRunningApp()),
)

server.registerTool(
  'app_read_logs',
  {
    title: 'Read App Logs',
    description: 'Return recent stdout and stderr lines from the running MarbleOS process.',
    inputSchema: { lines: z.number().optional() },
  },
  async (input) => {
    const lines =
      typeof input.lines === 'number' && Number.isFinite(input.lines)
        ? Math.max(1, Math.floor(input.lines))
        : 200
    return toolResponse({ logs: state.logs.slice(-lines) })
  },
)

server.registerTool(
  'app_get_state',
  {
    title: 'Get App State',
    description: 'Read the current MarbleOS window state from agent mode.',
    inputSchema: {},
  },
  async () => {
    const client = await ensureClient()
    return toolResponse(await client.call('app.getState'))
  },
)

server.registerTool(
  'dialog_set_open_dialog_response',
  {
    title: 'Preset Open Dialog',
    description: 'Preset the next native open dialog result so UI flows can be exercised like a user.',
    inputSchema: {
      canceled: z.boolean().optional(),
      filePaths: z.array(z.string()).optional(),
    },
  },
  async (input) => {
    const client = await ensureClient()
    return toolResponse(await client.call('dialog.setOpenDialogResponse', input))
  },
)

server.registerTool(
  'ui_snapshot',
  {
    title: 'UI Snapshot',
    description: 'Capture the current MarbleOS renderer text and interactive elements.',
    inputSchema: { maxTextLength: z.number().optional() },
  },
  async (input) => {
    const client = await ensureClient()
    return toolResponse(await client.call('ui.snapshot', input))
  },
)

server.registerTool(
  'ui_click',
  {
    title: 'UI Click',
    description: 'Click a visible element in MarbleOS by element id, selector, or text.',
    inputSchema: {
      elementId: z.string().optional(),
      selector: z.string().optional(),
      text: z.string().optional(),
    },
  },
  async (input) => {
    const client = await ensureClient()
    return toolResponse(await client.call('ui.click', input))
  },
)

server.registerTool(
  'ui_type',
  {
    title: 'UI Type',
    description: 'Focus a MarbleOS element and type text into it.',
    inputSchema: {
      elementId: z.string().optional(),
      selector: z.string().optional(),
      text: z.string(),
      replace: z.boolean().optional(),
    },
  },
  async (input) => {
    const client = await ensureClient()
    return toolResponse(await client.call('ui.type', input))
  },
)

server.registerTool(
  'ui_press',
  {
    title: 'UI Press',
    description: 'Send a key press to the focused MarbleOS window.',
    inputSchema: {
      key: z.string(),
      modifiers: z.array(z.string()).optional(),
    },
  },
  async (input) => {
    const client = await ensureClient()
    return toolResponse(await client.call('ui.press', input))
  },
)

server.registerTool(
  'ui_wait_for_text',
  {
    title: 'Wait For Text',
    description: 'Wait until text appears in the MarbleOS renderer.',
    inputSchema: {
      text: z.string(),
      timeoutMs: z.number().optional(),
    },
  },
  async (input) => {
    const client = await ensureClient()
    return toolResponse(await client.call('ui.waitForText', input))
  },
)

server.registerTool(
  'ui_screenshot',
  {
    title: 'UI Screenshot',
    description: 'Capture a screenshot of the MarbleOS window.',
    inputSchema: { path: z.string().optional() },
  },
  async (input) => {
    const client = await ensureClient()
    return toolResponse(await client.call('ui.screenshot', input))
  },
)

for (const contract of marbleInvokeContracts.filter((item) => item.mcp?.enabled)) {
  server.registerTool(
    contract.mcp.toolName,
    {
      title: contract.description,
      description: contract.description,
      inputSchema: contract.inputSchema instanceof z.ZodObject ? contract.inputSchema.shape : {},
    },
    async (input) => {
      const client = await ensureClient()
      const result = await client.call('control.invoke', {
        channel: contract.channel,
        input,
      })
      return toolResponse(result)
    },
  )
}

const transport = new StdioServerTransport()

server.connect(transport).catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
