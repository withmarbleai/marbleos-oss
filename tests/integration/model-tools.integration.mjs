#!/usr/bin/env node
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  SHARED_CURATED_APIFY_SERVER_NAME,
  listAvailableCuratedApifyApps,
} from '../../electron/curated-apify-apps.mjs'
import { MANAGED_COMPOSIO_MCP_SERVER_NAME } from '../../electron/managed-composio-mcp-config.mjs'
import { supportsNativeWebSearch } from '../../shared/native-web-search.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const REPO_ROOT = path.resolve(__dirname, '..', '..')
const DEFAULT_STATE_ROOT = path.join(os.tmpdir(), 'marbleos-oss-model-tool-tests')
const DEFAULT_RUN_TIMEOUT_MS = 4 * 60 * 1000
const DEFAULT_APP_START_TIMEOUT_MS = 45 * 1000
const DEFAULT_SCENARIO_RETRIES = 1
const DEFAULT_RATE_LIMIT_SCENARIO_RETRIES = 2
const HARNESS_DEFAULT_SANDBOX_MODE = 'danger-full-access'
const TRANSIENT_RETRY_BACKOFF_BASE_MS = 5000
const RATE_LIMIT_RETRY_BACKOFF_BASE_MS = 10000
const MAX_RETRY_BACKOFF_MS = 30000
const DEFAULT_TEST_CLAUDE_MODEL = 'claude-haiku-4-5-20251001'
const HIDDEN_MCP_SERVERS = new Set([
  MANAGED_COMPOSIO_MCP_SERVER_NAME,
  'codex_apps',
  'codex-apps',
  'marble_tools',
  'marble-tools',
])

const PROVIDERS = new Set(['openai', 'claude', 'chatgpt'])

const BUILTIN_SCENARIOS = [
  {
    id: 'builtin-web-search',
    label: 'Web Search',
    builtinGroupIds: ['__builtin_web_search'],
    prompt:
      'Use Web Search to do a minimal live sanity check for example.com. Save a short result in marble-output/web-search-smoke/result.txt. The file must include the text WEB_SEARCH_SMOKE_OK.',
    expectedFiles: [
      {
        relativePath: 'marble-output/web-search-smoke/result.txt',
        includes: ['WEB_SEARCH_SMOKE_OK'],
      },
    ],
  },
  {
    id: 'builtin-pdf',
    label: 'PDF',
    builtinGroupIds: ['__builtin_pdf'],
    prompt:
      'Use the PDF app capability to generate a one-page PDF report from metrics.csv. Also save the source report text as marble-output/pdf-report-smoke/source-report.md. The report and source file must include the text PDF_SMOKE_OK.',
    expectedFiles: [
      {
        relativePath: 'marble-output/pdf-report-smoke/source-report.md',
        includes: ['PDF_SMOKE_OK'],
      },
    ],
  },
  {
    id: 'builtin-spreadsheet',
    label: 'Spreadsheet',
    builtinGroupIds: ['__builtin_sheets'],
    prompt:
      'Use the Spreadsheet app to analyze metrics.csv. Save marble-output/spreadsheet-analysis-smoke/analysis.txt with the users metric and the text SPREADSHEET_SMOKE_OK.',
    expectedFiles: [
      {
        relativePath: 'marble-output/spreadsheet-analysis-smoke/analysis.txt',
        includes: ['SPREADSHEET_SMOKE_OK', '42'],
      },
    ],
  },
  {
    id: 'builtin-graphic',
    label: 'Graphic',
    builtinGroupIds: ['__builtin_svg'],
    prompt:
      'Use Graphic to generate a simple square PNG image of a polished MarbleOS smoke test badge. Save it as marble-output/marble-graphic-smoke/badge.png.',
    expectedFiles: [
      {
        relativePaths: [
          'marble-output/marble-graphic-smoke/badge.png',
        ],
        minBytes: 1024,
      },
    ],
    expectedArtifacts: [
      {
        label: 'File',
        relativePaths: [
          'marble-output/marble-graphic-smoke/badge.png',
        ],
      },
    ],
  },
  {
    id: 'builtin-slides',
    label: 'Slides',
    builtinGroupIds: ['__builtin_slides'],
    prompt:
      'Use the Slides app to create a three-slide Marp deck from README.md and metrics.csv. Save it as marble-output/smoke-slides/deck.md. Include SLIDES_SMOKE_OK in speaker-facing text.',
    expectedFiles: [
      {
        relativePaths: [
          'marble-output/smoke-slides/deck.md',
        ],
        includes: ['SLIDES_SMOKE_OK', '---'],
      },
    ],
    expectedArtifacts: [
      {
        label: 'File',
        relativePaths: [
          'marble-output/smoke-slides/deck.md',
        ],
      },
    ],
  },
  {
    id: 'builtin-html',
    label: 'HTML',
    builtinGroupIds: ['__builtin_html'],
    prompt:
      'Use the HTML app to create a small standalone dashboard from metrics.csv. Save it as marble-output/marble-html-smoke/dashboard.html. The HTML must include HTML_SMOKE_OK.',
    expectedFiles: [
      {
        relativePath: 'marble-output/marble-html-smoke/dashboard.html',
        includes: ['HTML_SMOKE_OK', '<html'],
      },
    ],
    expectedArtifacts: [
      {
        label: 'File',
        relativePath: 'marble-output/marble-html-smoke/dashboard.html',
      },
    ],
  },
]

const CURATED_PROMPTS_BY_APP_ID = {
  'website-content-crawler':
    'Use Website Reader to crawl https://example.com. Return a compact summary and include WEBSITE_CRAWLER_SMOKE_OK in the final answer.',
  'google-maps-scraper':
    'Use Google Maps Scraper to find 2 coffee shops in San Francisco. Return names and ratings when available, and include GOOGLE_MAPS_SMOKE_OK in the final answer.',
  'tiktok-scraper':
    'Use TikTok Scraper to pull at most 1 recent post for the hashtag "booktok". Summarize whether the connection returned data and include TIKTOK_SMOKE_OK in the final answer.',
  'instagram-scraper':
    'Use Instagram Scraper to search at most 1 result for the hashtag "openai". Summarize whether the connection returned data and include INSTAGRAM_SMOKE_OK in the final answer.',
  pinterest:
    'Use Pinterest Scraper to pull at most 1 result from https://www.pinterest.com/DoorTAGhq/. Call it with ingestImages set to true. Summarize whether the connection returned data, include one visible detail from any returned image, and include PINTEREST_SMOKE_OK in the final answer.',
  linkedin:
    'Use LinkedIn to search at most 1 post for "retail development Las Vegas". Summarize whether the connection returned data and include LINKEDIN_SMOKE_OK in the final answer.',
}

const ZAPIER_GROUPS = {
  gmail: {
    label: 'Gmail',
    prefixes: ['gmail_'],
    preferredTools: ['gmail_find_email'],
    prompt:
      'Use the Gmail connection through Zapier to run a read-only smoke test. Find at most 1 email from the last 7 days if the action supports a query. Do not send, create, update, or delete anything. Include GMAIL_SMOKE_OK in the final answer.',
  },
  google_calendar: {
    label: 'Calendar',
    prefixes: ['google_calendar_'],
    preferredTools: ['google_calendar_find_events'],
    prompt: () => {
      const today = new Date()
      const end = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000)
      return `Use the Google Calendar connection through Zapier to run a read-only smoke test. Find at most 1 event between ${formatDate(today)} and ${formatDate(end)}. Do not create, update, invite, or delete anything. Include CALENDAR_SMOKE_OK in the final answer.`
    },
  },
  notion: {
    label: 'Notion',
    prefixes: ['notion_'],
    preferredTools: ['notion_find_page_by_title'],
    prompt:
      'Use the Notion connection through Zapier to run a read-only smoke test. Search for at most 1 page matching "Marble". Do not create, update, or delete anything. Include NOTION_SMOKE_OK in the final answer.',
  },
  google_docs: {
    label: 'Docs',
    prefixes: ['google_docs_'],
    preferredTools: ['google_docs_find_a_document'],
    prompt:
      'Use the Google Docs connection through Zapier to run a read-only smoke test. Find at most 1 document matching "Marble". Do not create, update, or delete anything. Include DOCS_SMOKE_OK in the final answer.',
  },
  google_slides: {
    label: 'Slides',
    prefixes: ['google_slides_'],
    preferredTools: [],
    prompt:
      'Use the Google Slides connection through Zapier to run a read-only smoke test. Find at most 1 presentation matching "Marble". Do not create, update, or delete anything. Include GOOGLE_SLIDES_SMOKE_OK in the final answer.',
  },
  google_sheets: {
    label: 'Google Sheets',
    prefixes: ['google_sheets_', 'sheets_'],
    preferredTools: [],
    prompt:
      'Use the Google Sheets connection through Zapier to run a read-only smoke test. Find at most 1 spreadsheet matching "Marble". Do not create, update, or delete anything. Include GOOGLE_SHEETS_SMOKE_OK in the final answer.',
  },
  slack: {
    label: 'Slack',
    prefixes: ['slack_'],
    preferredTools: [],
    prompt:
      'Use the Slack connection through Zapier to run a read-only smoke test. Search at most 1 item matching "Marble". Do not send, create, update, or delete anything. Include SLACK_SMOKE_OK in the final answer.',
  },
}

function parseArgs(argv) {
  const options = {
    provider: process.env.MARBLEOS_TEST_PROVIDER || 'openai',
    suite: process.env.MARBLEOS_TEST_SUITE || 'connected',
    tool: process.env.MARBLEOS_TEST_TOOL || 'all',
    setupOnly: false,
    list: false,
    includeMutatingZapierTools: process.env.MARBLEOS_TEST_ALLOW_MUTATIONS === '1',
    timeoutMs: readPositiveInt(process.env.MARBLEOS_TEST_RUN_TIMEOUT_MS, DEFAULT_RUN_TIMEOUT_MS),
    stateRoot: process.env.MARBLEOS_TEST_STATE_ROOT || DEFAULT_STATE_ROOT,
  }

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    const readValue = () => {
      if (arg.includes('=')) return arg.slice(arg.indexOf('=') + 1)
      index += 1
      return argv[index]
    }

    if (arg === '--setup-only' || arg === '--setup-chatgpt') {
      options.setupOnly = true
    } else if (arg === '--list') {
      options.list = true
    } else if (arg === '--provider' || arg.startsWith('--provider=')) {
      options.provider = readValue()
    } else if (arg === '--suite' || arg.startsWith('--suite=')) {
      options.suite = readValue()
    } else if (arg === '--tool' || arg.startsWith('--tool=')) {
      options.tool = readValue()
    } else if (arg === '--timeout-ms' || arg.startsWith('--timeout-ms=')) {
      options.timeoutMs = readPositiveInt(readValue(), DEFAULT_RUN_TIMEOUT_MS)
    } else if (arg === '--state-root' || arg.startsWith('--state-root=')) {
      options.stateRoot = readValue()
    } else if (arg === '--include-mutating-zapier-tools') {
      options.includeMutatingZapierTools = true
    } else if (arg === '--help' || arg === '-h') {
      printHelp()
      process.exit(0)
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  return options
}

function printHelp() {
  console.log(`Live MarbleOS model/tool integration harness

Usage:
  npm run test:model-tools -- --provider openai
  npm run test:model-tools -- --provider claude
  npm run test:model-tools:chatgpt-setup
  npm run test:model-tools -- --provider chatgpt

Options:
  --provider <openai|claude|chatgpt|all>
  --suite <smoke|builtins|curated|mcp|connected>
  --tool <scenario-id|all>
  --setup-only
  --timeout-ms <ms>
  --list

Environment:
  MARBLEOS_TEST_APP_PATH points at a packaged MarbleOS executable to test.
  MARBLEOS_TEST_OPENAI_API_KEY is required for OpenAI runs and image generation.
  MARBLEOS_TEST_APIFY_API_KEY enables curated Apify tools.
  MARBLEOS_TEST_CLAUDE_API_KEY is required for explicit Claude runs.
  MARBLEOS_TEST_CLAUDE_MODEL defaults to ${DEFAULT_TEST_CLAUDE_MODEL}.
  MARBLEOS_TEST_ZAPIER_CREDENTIAL enables Zapier-backed tool tests.
  MARBLEOS_TEST_CODEX_HOME overrides the per-provider test Codex home.
`)
}

function readPositiveInt(value, fallback) {
  const parsed = Number.parseInt(value || '', 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function splitList(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function mergePathList(...values) {
  return values
    .flatMap((value) => String(value || '').split(path.delimiter))
    .map((item) => item.trim())
    .filter(Boolean)
    .join(path.delimiter)
}

function formatDate(date) {
  return date.toISOString().slice(0, 10)
}

function providerList(providerOption) {
  if (providerOption === 'all') {
    return [...PROVIDERS]
  }

  const providers = splitList(providerOption)
  for (const provider of providers) {
    if (!PROVIDERS.has(provider)) {
      throw new Error(`Unsupported provider "${provider}".`)
    }
  }
  return providers
}

function getElectronBinaryPath() {
  return path.join(
    REPO_ROOT,
    'node_modules',
    '.bin',
    process.platform === 'win32' ? 'electron.cmd' : 'electron',
  )
}

function getAppLaunchTarget() {
  const packagedAppPath = process.env.MARBLEOS_TEST_APP_PATH?.trim()
  if (packagedAppPath) {
    return {
      command: packagedAppPath,
      args: [],
      mode: 'packaged',
    }
  }

  return {
    command: getElectronBinaryPath(),
    args: ['.'],
    mode: 'dev',
  }
}

function getProviderPaths(options, provider) {
  const stateRoot = resolveTestStatePath(options.stateRoot)
  const providerRoot = path.join(stateRoot, provider)
  return {
    providerRoot,
    home: path.join(providerRoot, 'home'),
    workspace: path.join(providerRoot, 'workspace'),
    codexHome: process.env.MARBLEOS_TEST_CODEX_HOME
      ? resolveTestStatePath(process.env.MARBLEOS_TEST_CODEX_HOME)
      : path.join(stateRoot, 'codex-homes', provider),
    logs: path.join(providerRoot, 'home', 'user-data'),
  }
}

function resolveTestStatePath(value) {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if (!trimmed) {
    return DEFAULT_STATE_ROOT
  }

  return path.isAbsolute(trimmed)
    ? trimmed
    : path.resolve(os.tmpdir(), trimmed)
}

async function prepareProviderDirectories(options, provider, paths) {
  if (provider !== 'chatgpt' || options.setupOnly) {
    await fsp.rm(paths.home, { recursive: true, force: true })
  }

  await fsp.rm(paths.workspace, { recursive: true, force: true })
  await fsp.mkdir(paths.home, { recursive: true })
  await fsp.mkdir(paths.workspace, { recursive: true })
  await fsp.mkdir(paths.codexHome, { recursive: true })
  await writeWorkspaceFixture(paths.workspace)
  await writeHarnessSettings(paths)
}

async function writeWorkspaceFixture(workspaceRoot) {
  await fsp.writeFile(
    path.join(workspaceRoot, 'README.md'),
    [
      '# MarbleOS model tool integration workspace',
      '',
      'This fixture is intentionally small and deterministic.',
      '',
      '- It is used by live model/tool sanity tests.',
      '- The model may create smoke-test artifacts here.',
      '',
    ].join('\n'),
    'utf8',
  )
  await fsp.writeFile(
    path.join(workspaceRoot, 'metrics.csv'),
    ['name,value', 'users,42', 'revenue,1050', 'retention,0.88', ''].join('\n'),
    'utf8',
  )
  await fsp.writeFile(
    path.join(workspaceRoot, 'notes.txt'),
    'The integration harness expects short, direct outputs and smoke-test artifacts.\n',
    'utf8',
  )
}

async function writeHarnessSettings(paths) {
  await fsp.mkdir(paths.logs, { recursive: true })
  const settingsPath = path.join(paths.logs, 'settings.json')
  const settings = {
    currentWorkspaceRoot: paths.workspace,
    sandboxMode: HARNESS_DEFAULT_SANDBOX_MODE,
  }

  await fsp.writeFile(settingsPath, `${JSON.stringify(settings, null, 2)}\n`, 'utf8')
}

class AgentClient {
  constructor(socketPath, token) {
    this.socketPath = socketPath
    this.token = token
    this.socket = null
    this.buffer = ''
    this.nextId = 1
    this.pending = new Map()
  }

  async connect(timeoutMs = DEFAULT_APP_START_TIMEOUT_MS) {
    const deadline = Date.now() + timeoutMs
    let lastError = null

    while (Date.now() < deadline) {
      try {
        await this.openSocket()
        await this.call('ping')
        return
      } catch (error) {
        lastError = error
        this.close()
        await wait(200)
      }
    }

    throw lastError || new Error('Timed out connecting to MarbleOS agent socket.')
  }

  openSocket() {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection(this.socketPath)
      socket.setEncoding('utf8')
      socket.once('connect', () => {
        this.socket = socket
        socket.on('data', (chunk) => this.handleData(chunk))
        socket.on('error', (error) => this.rejectAll(error))
        socket.on('close', () => this.rejectAll(new Error('Agent socket closed.')))
        resolve()
      })
      socket.once('error', reject)
    })
  }

  handleData(chunk) {
    this.buffer += chunk

    while (true) {
      const lineBreakIndex = this.buffer.indexOf('\n')
      if (lineBreakIndex === -1) {
        break
      }

      const line = this.buffer.slice(0, lineBreakIndex).trim()
      this.buffer = this.buffer.slice(lineBreakIndex + 1)
      if (!line) {
        continue
      }

      let message = null
      try {
        message = JSON.parse(line)
      } catch {
        continue
      }

      const pending = this.pending.get(message.id)
      if (!pending) {
        continue
      }

      this.pending.delete(message.id)
      if (message.error) {
        pending.reject(new Error(message.error.message || 'Unknown agent error.'))
      } else {
        pending.resolve(message.result)
      }
    }
  }

  rejectAll(error) {
    for (const pending of this.pending.values()) {
      pending.reject(error)
    }
    this.pending.clear()
  }

  call(method, params = {}) {
    if (!this.socket) {
      throw new Error('Agent socket is not connected.')
    }

    const id = this.nextId
    this.nextId += 1

    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.socket.write(`${JSON.stringify({ id, token: this.token, method, params })}\n`)
    })
  }

  invoke(channel, input) {
    return this.call('control.invoke', { channel, input })
  }

  close() {
    if (this.socket) {
      this.socket.destroy()
      this.socket = null
    }
  }
}

class MarbleApp {
  constructor(options, provider, paths) {
    this.options = options
    this.provider = provider
    this.paths = paths
    this.token = randomUUID()
    this.socketPath =
      process.platform === 'win32'
        ? `\\\\.\\pipe\\marbleos-model-tools-${process.pid}-${Date.now()}`
        : path.join('/tmp', `mos-${process.pid}-${provider}-${Date.now()}.sock`)
    this.child = null
    this.client = new AgentClient(this.socketPath, this.token)
    this.outputLines = []
  }

  async launch() {
    const launchTarget = getAppLaunchTarget()
    if (!fs.existsSync(launchTarget.command)) {
      const hint = launchTarget.mode === 'packaged'
        ? 'Check MARBLEOS_TEST_APP_PATH.'
        : 'Run npm install first.'
      throw new Error(`MarbleOS launcher not found at ${launchTarget.command}. ${hint}`)
    }

    if (launchTarget.mode === 'dev') {
      const distIndex = path.join(REPO_ROOT, 'dist', 'index.html')
      if (!fs.existsSync(distIndex)) {
        throw new Error('dist/index.html was not found. Run npm run build before the live integration suite.')
      }
    }

    const env = {
      ...process.env,
      HOME: process.platform === 'darwin' ? os.homedir() : this.paths.home,
      MARBLEOS_USER_DATA_DIR: this.paths.logs,
      MARBLEOS_CODEX_HOME: this.paths.codexHome,
      GIT_CEILING_DIRECTORIES: mergePathList(
        process.env.GIT_CEILING_DIRECTORIES,
        this.paths.providerRoot,
      ),
    }
    for (const key of Object.keys(env)) {
      if (key.startsWith('MARBLEOS_TEST_')) {
        delete env[key]
      }
    }
    delete env.MARBLEOS_CODEX_PATH
    delete env.OPENAI_API_KEY
    delete env.ANTHROPIC_API_KEY

    this.child = spawn(
      launchTarget.command,
      [
        ...launchTarget.args,
        '--agent-mode',
        `--agent-socket=${this.socketPath}`,
        `--agent-token=${this.token}`,
      ],
      {
        cwd: REPO_ROOT,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )

    this.child.stdout.on('data', (chunk) => this.recordOutput('stdout', chunk))
    this.child.stderr.on('data', (chunk) => this.recordOutput('stderr', chunk))

    await this.client.connect(DEFAULT_APP_START_TIMEOUT_MS)
    await this.client.call('ui.snapshot', { maxTextLength: 1000 })
  }

  recordOutput(stream, chunk) {
    for (const line of chunk.toString('utf8').split(/\r?\n/)) {
      if (line.trim()) {
        this.outputLines.push(`[${stream}] ${line}`)
      }
    }
    if (this.outputLines.length > 400) {
      this.outputLines.splice(0, this.outputLines.length - 400)
    }
  }

  async close() {
    this.client.close()
    if (!this.child) {
      return
    }

    const child = this.child
    this.child = null
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        child.kill('SIGKILL')
      }, 5000)
      child.once('exit', () => {
        clearTimeout(timer)
        resolve()
      })
      child.kill('SIGTERM')
    })
  }

  async clickText(text) {
    return this.client.call('ui.click', { text })
  }

  async type(selector, text) {
    return this.client.call('ui.type', { selector, text, replace: true })
  }

  async waitForText(text, timeoutMs = 30000) {
    return this.client.call('ui.waitForText', { text, timeoutMs })
  }

  async invoke(channel, input) {
    return this.client.invoke(channel, input)
  }

  async runWorkflowPrompt(input) {
    return this.client.call('app.runWorkflowPrompt', input)
  }

  async getWorkflowRun(runId) {
    return this.client.call('app.getWorkflowRun', { runId })
  }

  async openWorkspaceViaUi() {
    await this.client.call('dialog.setOpenDialogResponse', {
      canceled: false,
      filePaths: [this.paths.workspace],
    })
    await this.invoke('workspace:open', {})
    await waitFor(async () => {
      const bootstrap = await this.invoke('app:get-bootstrap')
      return bootstrap.workspaceRoot === this.paths.workspace
    }, 30000, `Workspace did not open: ${this.paths.workspace}`)
    await this.waitForText(path.basename(this.paths.workspace), 30000).catch(() => {})
  }
}

async function configureProvider(app, provider, options) {
  if (provider === 'chatgpt') {
    if (options.setupOnly) {
      const { chatGptAccounts } = await app.invoke('codex:get-auth-status')
      const active = chatGptAccounts.find(account => account.active)
      const { loginId } = await app.invoke('codex:start-chatgpt-login',
        active ? { clientId: active.clientId } : {})
      console.log('Complete the ChatGPT authorization in your browser.')
      await waitFor(async () => {
        const status = await app.invoke('codex:get-auth-status')
        if (status.lastChatGptLoginId !== loginId) return false
        if (status.lastChatGptLoginSucceeded === false) {
          throw new Error(status.lastChatGptLoginError)
        }
        return status.lastChatGptLoginSucceeded && status.authMethod === 'chatgpt'
      }, 120000, 'Timed out waiting for ChatGPT OAuth completion.')
      return
    }
    const status = await app.invoke('codex:get-auth-status')
    if (!status.chatGptAccounts.some(account => account.active)) {
      throw new Error(
        `ChatGPT is not authenticated in ${app.paths.logs}. Run npm run test:model-tools:chatgpt-setup first.`,
      )
    }
    await app.invoke('app:configure-ai-connection', { providerId: 'marble' })
  } else {
    await app.invoke('app:set-provider-key', {
      provider,
      apiKey: process.env[providerKeyVariable(provider)],
    })
    await app.invoke('app:configure-ai-connection', {
      providerId: provider,
      ...(provider === 'claude' && {
        model: process.env.MARBLEOS_TEST_CLAUDE_MODEL?.trim() || DEFAULT_TEST_CLAUDE_MODEL,
      }),
    })
  }

  if (provider !== 'openai' && process.env.MARBLEOS_TEST_OPENAI_API_KEY) {
    await app.invoke('app:set-provider-key', {
      provider: 'openai',
      apiKey: process.env.MARBLEOS_TEST_OPENAI_API_KEY,
    })
  }
}

async function configureConnectedTools(app) {
  if (process.env.MARBLEOS_TEST_APIFY_API_KEY) {
    await app.invoke('app:set-provider-key', {
      provider: 'apify',
      apiKey: process.env.MARBLEOS_TEST_APIFY_API_KEY,
    })
  }

  if (process.env.MARBLEOS_TEST_ZAPIER_CREDENTIAL) {
    await app.invoke('codex:add-mcp-server', {
      name: 'zapier',
      transport: 'streamable_http',
      url: 'https://mcp.zapier.com/api/v1/connect',
      authMode: 'bearer_token',
      bearerToken: process.env.MARBLEOS_TEST_ZAPIER_CREDENTIAL,
    })
  }
}

function buildProviderSmokeScenario(provider) {
  const sentinel = `PROVIDER_${provider.toUpperCase()}_SMOKE_OK`
  const providerArtifactSlug = provider.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()
  return {
    id: `provider-${provider}-smoke`,
    label: `${provider} provider smoke`,
    prompt:
      `Create marble-output/${providerArtifactSlug}-provider-smoke/provider-smoke-${provider}.txt containing exactly ${sentinel}. Then respond with one short sentence.`,
    expectedFiles: [
      {
        relativePaths: [
          `marble-output/${providerArtifactSlug}-provider-smoke/provider-smoke-${provider}.txt`,
        ],
        includes: [sentinel],
      },
    ],
  }
}

function buildCuratedScenarios(statuses) {
  if (!process.env.MARBLEOS_TEST_APIFY_API_KEY?.trim()) return []
  const curatedStatus = statuses?.find((status) => status.name === SHARED_CURATED_APIFY_SERVER_NAME)
  const availableTools = new Set(Object.keys(curatedStatus?.tools || {}))

  return listAvailableCuratedApifyApps()
    .filter((app) => statuses === null || availableTools.has(app.toolName))
    .map((app) => ({
      id: `curated-${app.id}`,
      label: app.title,
      appId: app.groupId,
      prompt: CURATED_PROMPTS_BY_APP_ID[app.id],
      expectedMcpCall: buildCuratedExpectedMcpCall(app),
    }))
    .filter((scenario) => Boolean(scenario.prompt))
}

function buildCuratedExpectedMcpCall(app) {
  const expectedCall = {
    server: SHARED_CURATED_APIFY_SERVER_NAME,
    tool: app.toolName,
  }

  if (app.id === 'pinterest') {
    return {
      ...expectedCall,
      argumentsIncludes: ['"ingestImages": true'],
      resultIncludes: ['"type": "image"', '"mimeType": "image/'],
    }
  }

  return expectedCall
}

function buildZapierScenarios(statuses, options) {
  const zapierStatus = statuses.find((status) => status.name === 'zapier')
  if (!zapierStatus || !process.env.MARBLEOS_TEST_ZAPIER_CREDENTIAL) {
    return []
  }

  const entries = Object.entries(zapierStatus.tools || {}).filter(
    ([toolName]) => toolName !== 'get_configuration_url',
  )
  const grouped = new Map()

  for (const [toolName, tool] of entries) {
    const groupId = getZapierGroupId(toolName, tool)
    if (!groupId || !ZAPIER_GROUPS[groupId]) {
      continue
    }
    if (!grouped.has(groupId)) {
      grouped.set(groupId, [])
    }
    grouped.get(groupId).push([toolName, tool])
  }

  const scenarios = []
  for (const [groupId, tools] of grouped) {
    const group = ZAPIER_GROUPS[groupId]
    const selectedTool = chooseZapierTool(tools, group, options)
    if (!selectedTool) {
      continue
    }

    const [toolName] = selectedTool
    const basePrompt = typeof group.prompt === 'function' ? group.prompt() : group.prompt
    const prompt = `${basePrompt} Use the exact MCP tool ${toolName} from the zapier server. Do not call marble_curated_apps or any other server. Do not call list_mcp_resources or list_mcp_resource_templates first.`
    scenarios.push({
      id: `zapier-${groupId}`,
      label: group.label,
      appId: groupId,
      prompt,
      expectedMcpCall: {
        server: 'zapier',
        tool: toolName,
      },
    })
  }

  return scenarios.sort((left, right) => left.id.localeCompare(right.id))
}

function buildGenericMcpScenarios(statuses) {
  const scenarios = []

  for (const status of statuses) {
    if (!status?.name || HIDDEN_MCP_SERVERS.has(status.name)) {
      continue
    }
    if (status.name === 'zapier' || status.name === SHARED_CURATED_APIFY_SERVER_NAME) {
      continue
    }

    const entries = Object.entries(status.tools || {})
    const selected = entries.find(([toolName]) => isReadOnlyToolName(toolName)) || entries[0]
    if (!selected) {
      continue
    }

    const [toolName] = selected
    scenarios.push({
      id: `mcp-${status.name}`,
      label: status.name,
      appId: `mcp_${status.name}`,
      prompt:
        `Use the ${status.name} connected tool ${toolName} for a minimal read-only smoke test. If the tool requires an input, use the smallest safe query for "Marble". Include MCP_${sanitizeForSentinel(status.name)}_SMOKE_OK in the final answer.`,
      expectedMcpCall: {
        server: status.name,
        tool: toolName,
      },
    })
  }

  return scenarios
}

function getZapierGroupId(toolName, tool) {
  for (const [groupId, group] of Object.entries(ZAPIER_GROUPS)) {
    if (group.prefixes.some((prefix) => toolName.startsWith(prefix))) {
      return groupId
    }
  }

  const title = typeof tool?.annotations?.title === 'string' ? tool.annotations.title : ''
  const serviceLabel = title.includes(':') ? title.slice(0, title.indexOf(':')) : ''
  const normalized = normalizeServiceLabel(serviceLabel)
  const serviceMap = {
    gmail: 'gmail',
    googlecalendar: 'google_calendar',
    googlecal: 'google_calendar',
    notion: 'notion',
    googledocs: 'google_docs',
    googleslides: 'google_slides',
    googlesheets: 'google_sheets',
    slack: 'slack',
  }
  return serviceMap[normalized] || null
}

function normalizeServiceLabel(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

function chooseZapierTool(tools, group, options) {
  for (const preferred of group.preferredTools) {
    const match = tools.find(([toolName]) => toolName === preferred)
    if (match) {
      return match
    }
  }

  const readOnly = tools.find(([toolName]) => isReadOnlyToolName(toolName))
  if (readOnly) {
    return readOnly
  }

  if (options.includeMutatingZapierTools) {
    return tools[0]
  }

  return null
}

function isReadOnlyToolName(toolName) {
  if (
    /(add|append|archive|copy|create|delete|draft|insert|move|publish|remove|replace|send|share|trash|update|write)/i.test(
      toolName,
    )
  ) {
    return false
  }

  return /(find|search|list|get|retrieve|read|lookup|info|information|query|fetch|crawl|scrape|extract|analy[sz]e)/i.test(
    toolName,
  )
}

function sanitizeForSentinel(value) {
  return String(value || 'TOOL').replace(/[^A-Za-z0-9]+/g, '_').toUpperCase()
}

function selectScenarios(options, provider, statuses) {
  const suites = new Set(splitList(options.suite))
  const scenarios = [
    buildProviderSmokeScenario(provider),
    { id: 'task-metadata', label: 'AI-generated task label and summary' },
  ]

  if (suites.has('all')) {
    suites.add('builtins')
    suites.add('curated')
    suites.add('mcp')
  }

  if (suites.has('smoke')) {
    return filterScenarios(scenarios, options.tool)
  }

  if (suites.has('builtins') || suites.has('connected')) {
    const providerId = provider === 'chatgpt' ? 'marble' : provider
    for (const scenario of BUILTIN_SCENARIOS) {
      if (scenario.id === 'builtin-web-search' && !supportsNativeWebSearch(providerId)) continue
      if (scenario.id === 'builtin-graphic' && !process.env.MARBLEOS_TEST_OPENAI_API_KEY?.trim()) continue
      scenarios.push(scenario)
    }
  }

  if (suites.has('curated') || suites.has('connected') || suites.has('mcp')) {
    scenarios.push(...buildCuratedScenarios(statuses))
  }

  if (statuses && (suites.has('mcp') || suites.has('connected'))) {
    scenarios.push(...buildZapierScenarios(statuses, options))
    scenarios.push(...buildGenericMcpScenarios(statuses))
  }

  return filterScenarios(dedupeScenarios(scenarios), options.tool)
}

function needsConnectedToolSetup(options) {
  const suites = new Set(splitList(options.suite))
  return (
    suites.has('all') ||
    suites.has('connected') ||
    suites.has('curated') ||
    suites.has('mcp')
  )
}

function needsRuntimeMcpDiscovery(options) {
  const suites = new Set(splitList(options.suite))
  return suites.has('all') || suites.has('connected') || suites.has('mcp')
}

function filterScenarios(scenarios, toolOption) {
  if (!toolOption || toolOption === 'all') {
    return scenarios
  }

  const wanted = new Set(splitList(toolOption))
  return scenarios.filter((scenario) => wanted.has(scenario.id))
}

function dedupeScenarios(scenarios) {
  const seen = new Set()
  const deduped = []
  for (const scenario of scenarios) {
    if (seen.has(scenario.id)) {
      continue
    }
    seen.add(scenario.id)
    deduped.push(scenario)
  }
  return deduped
}

function listableScenarios(options, providers) {
  // Listing has no running app to query for installed tools.
  return dedupeScenarios(providers.flatMap((provider) => selectScenarios(options, provider, null)))
}

async function runScenario(app, scenario, options) {
  if (scenario.id === 'task-metadata') {
    const metadata = await app.invoke('app:generate-talk-direct-run-metadata', {
      message: 'Compare daily signup counts across the last two weeks.',
    })
    assert.equal(metadata.source, 'ai')
    assert.ok(metadata.label.trim())
    assert.ok(metadata.summary.trim())
    return {}
  }

  const started = await app.runWorkflowPrompt({
    prompt: scenario.prompt,
    label: scenario.label,
    appId: resolveScenarioAppId(scenario),
    sandboxMode: scenario.sandboxMode || HARNESS_DEFAULT_SANDBOX_MODE,
  })
  const runId = started.runId
  assert.ok(runId, 'Renderer workflow seam did not return a run id.')

  await waitForRendererRunStatus(
    app,
    runId,
    new Set(['running', 'completed', 'failed']),
    30000,
  )

  const transcript = await waitForRunTranscript(app, runId, options.timeoutMs)
  if (transcript.complete?.success !== true) {
    const message = transcript.errorMessage || 'Run did not succeed.'
    if (isRetryableRunError(message)) {
      throw createRetryableError(message)
    }
    throw new Error(message)
  }
  await waitForRendererRunStatus(app, runId, new Set(['completed']), 30000)

  if (scenario.expectedMcpCall) {
    const calls = collectMcpCalls(transcript.entries)
    const matchingCalls = calls.filter(
      (call) =>
        call.server === scenario.expectedMcpCall.server &&
        call.tool === scenario.expectedMcpCall.tool,
    )
    if (matchingCalls.length === 0) {
      const retryableServerFailure = calls.find(
        (call) =>
          call.server === scenario.expectedMcpCall.server &&
          call.errorText &&
          isRetryableMcpError(call.errorText),
      )
      if (retryableServerFailure) {
        throw createRetryableError(
          `Expected MCP call ${scenario.expectedMcpCall.server}/${scenario.expectedMcpCall.tool}, but ${retryableServerFailure.server}/${retryableServerFailure.tool} failed first: ${retryableServerFailure.errorText}`,
        )
      }

      const startupError = findRetryableMcpStartupError(
        transcript.entries,
        scenario.expectedMcpCall.server,
      )
      if (startupError) {
        throw createRetryableError(
          `Expected MCP call ${scenario.expectedMcpCall.server}/${scenario.expectedMcpCall.tool}, but ${scenario.expectedMcpCall.server} failed during startup: ${startupError}`,
        )
      }
    }
    assert.ok(
      matchingCalls.length > 0,
      `Expected MCP call ${scenario.expectedMcpCall.server}/${scenario.expectedMcpCall.tool}.`,
    )
    const failedCall = matchingCalls.find((call) => call.errorText)
    if (failedCall) {
      const message = `MCP call failed: ${failedCall.errorText}`
      if (isRetryableMcpError(failedCall.errorText)) {
        throw createRetryableError(message)
      }
      throw new Error(message)
    }

    assertMcpCallTextIncludes(
      matchingCalls,
      'argumentsText',
      scenario.expectedMcpCall.argumentsIncludes,
      `${scenario.expectedMcpCall.server}/${scenario.expectedMcpCall.tool} arguments`,
    )
    assertMcpCallTextIncludes(
      matchingCalls,
      'resultText',
      scenario.expectedMcpCall.resultIncludes,
      `${scenario.expectedMcpCall.server}/${scenario.expectedMcpCall.tool} result`,
    )
  }

  for (const expectedFile of scenario.expectedFiles || []) {
    const { relativePath, content, byteLength } = await readExpectedFile(app, expectedFile, runId)
    for (const needle of expectedFile.includes || []) {
      assert.ok(
        content.includes(needle),
        `${relativePath} did not include ${needle}.`,
      )
    }
    if (typeof expectedFile.minBytes === 'number') {
      assert.ok(
        byteLength >= expectedFile.minBytes,
        `${relativePath} was ${byteLength} bytes, expected at least ${expectedFile.minBytes}.`,
      )
    }
  }

  for (const expectedArtifact of scenario.expectedArtifacts || []) {
    assertExpectedArtifact(transcript.entries, expectedArtifact, runId)
  }

  return {
    runId,
    logPath: getRunLogPath(app, runId),
  }
}

async function readExpectedFile(app, expectedFile, runId) {
  const candidatePaths = expectedFile.relativePaths || [expectedFile.relativePath]
  const tried = []

  for (const candidate of candidatePaths) {
    const relativePath = resolveExpectedFilePath(candidate, runId)
    tried.push(relativePath)
    try {
      const buffer = await fsp.readFile(path.join(app.paths.workspace, relativePath))
      return {
        relativePath,
        content: buffer.toString('utf8'),
        byteLength: buffer.length,
      }
    } catch (error) {
      if (!error || error.code !== 'ENOENT') {
        throw error
      }
    }
  }

  throw new Error(`Expected file not found. Tried: ${tried.join(', ')}`)
}

function resolveExpectedFilePath(candidate, runId) {
  return typeof candidate === 'function' ? candidate(runId) : candidate
}

function assertExpectedArtifact(entries, expectedArtifact, runId) {
  const candidatePaths = expectedArtifact.relativePaths || [expectedArtifact.relativePath]
  const resolvedPaths = candidatePaths.map((candidate) =>
    resolveExpectedFilePath(candidate, runId),
  )
  const artifactEvents = entries
    .map((entry) => entry.event)
    .filter((event) => event?.type === 'session.artifact')
  const matchingArtifact = artifactEvents.find(
    (event) =>
      event.label === expectedArtifact.label &&
      resolvedPaths.includes(event.relativePath),
  )

  assert.ok(
    matchingArtifact,
    `Expected ${expectedArtifact.label} artifact event for one of: ${resolvedPaths.join(', ')}`,
  )
}

function resolveScenarioAppId(scenario) {
  if (typeof scenario.appId === 'string' && scenario.appId.trim()) {
    return scenario.appId.trim()
  }

  if (Array.isArray(scenario.builtinGroupIds) && scenario.builtinGroupIds.length > 0) {
    return scenario.builtinGroupIds.join('+')
  }

  return null
}

function getRunLogPath(app, runId) {
  return path.join(app.paths.logs, 'logs', 'codex-runs', `${runId}.jsonl`)
}

async function waitForRendererRunStatus(app, runId, expectedStatuses, timeoutMs) {
  let latestRun = null
  await waitFor(async () => {
    latestRun = await app.getWorkflowRun(runId)
    return latestRun && expectedStatuses.has(latestRun.status)
  }, timeoutMs, `Renderer did not show run ${runId} in one of: ${Array.from(expectedStatuses).join(', ')}`)

  return latestRun
}

async function waitForRunTranscript(app, runId, timeoutMs) {
  const logPath = getRunLogPath(app, runId)
  const deadline = Date.now() + timeoutMs
  let lastEntries = []

  while (Date.now() < deadline) {
    lastEntries = await readJsonl(logPath).catch(() => [])
    const completeEntry = lastEntries.find((entry) => entry.event?.type === 'session.complete')
    const errorEntry = lastEntries.find((entry) => entry.event?.type === 'session.error')

    if (completeEntry) {
      return {
        entries: lastEntries,
        complete: completeEntry.event,
        errorMessage: errorEntry?.event?.message || null,
      }
    }

    if (errorEntry) {
      return {
        entries: lastEntries,
        complete: null,
        errorMessage: errorEntry.event.message,
      }
    }

    await wait(1000)
  }

  return {
    entries: lastEntries,
    complete: null,
    errorMessage: `Timed out waiting for run ${runId}. Log path: ${logPath}`,
  }
}

async function readJsonl(filePath) {
  const raw = await fsp.readFile(filePath, 'utf8')
  return raw
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line))
}

function collectMcpCalls(entries) {
  const calls = []

  for (const entry of entries) {
    const parsed = entry.event?.parsed
    if (!parsed || typeof parsed !== 'object') {
      continue
    }

    const appServerItem = parsed.params?.item
    if (appServerItem?.type === 'mcpToolCall') {
      calls.push({
        server: appServerItem.server || '',
        tool: appServerItem.tool || '',
        argumentsText: stringifyMaybe(appServerItem.arguments),
        resultText: stringifyMaybe(appServerItem.result),
        errorText: stringifyMaybe(appServerItem.error),
      })
      continue
    }

    const execItem = parsed.item
    if (execItem?.type === 'mcp_tool_call') {
      calls.push({
        server: execItem.server || '',
        tool: execItem.tool || '',
        argumentsText: stringifyMaybe(execItem.arguments),
        resultText: stringifyMaybe(execItem.result),
        errorText: stringifyMaybe(execItem.error),
      })
    }
  }

  return calls
}

function assertMcpCallTextIncludes(calls, fieldName, expectedNeedles, label) {
  if (!Array.isArray(expectedNeedles) || expectedNeedles.length === 0) {
    return
  }

  const matchingCall = calls.find((call) => {
    const text = typeof call[fieldName] === 'string' ? call[fieldName] : ''
    return expectedNeedles.every((needle) => text.includes(needle))
  })

  assert.ok(
    matchingCall,
    `Expected ${label} to include ${expectedNeedles.join(', ')}.`,
  )
}

function stringifyMaybe(value) {
  if (value === null || typeof value === 'undefined') {
    return ''
  }

  if (typeof value === 'string') {
    return value
  }

  return JSON.stringify(value)
}

function findRetryableMcpStartupError(entries, serverName) {
  for (const entry of entries) {
    const text = stringifyMaybe(entry.event?.raw || entry.event?.message || '')
    if (
      text.includes(`MCP server '${serverName}'`) &&
      isRetryableMcpError(text)
    ) {
      return text
    }
  }

  return ''
}

function isRetryableMcpError(errorText) {
  if (isRateLimitError(errorText)) {
    return true
  }

  return /Transport send error|upstream connect error|reset before headers|connection termination|remote connection failure|Connection refused|Unexpected content type/i.test(
    errorText,
  )
}

function isRetryableRunError(errorText) {
  if (isRateLimitError(errorText)) {
    return true
  }

  return /temporarily unavailable|overloaded|ECONNRESET|connection reset/i.test(
    errorText,
  )
}

function isRateLimitError(errorText) {
  return /429|Too Many Requests|rate limit|rate_limit/i.test(errorText)
}

function createRetryableError(message) {
  const error = new Error(message)
  error.retryable = true
  return error
}

function isRetryableError(error) {
  return Boolean(error && error.retryable === true)
}

function getScenarioRetryLimit(scenario, error) {
  if (!isRetryableError(error)) {
    return 0
  }

  if (isRateLimitError(error.message)) {
    return scenario.rateLimitRetries ?? DEFAULT_RATE_LIMIT_SCENARIO_RETRIES
  }

  return scenario.retries ?? DEFAULT_SCENARIO_RETRIES
}

function getScenarioRetryDelayMs(error, retryNumber) {
  const baseDelayMs = isRateLimitError(error.message)
    ? RATE_LIMIT_RETRY_BACKOFF_BASE_MS
    : TRANSIENT_RETRY_BACKOFF_BASE_MS
  const uncappedDelayMs = baseDelayMs * 2 ** Math.max(0, retryNumber - 1)
  return Math.min(uncappedDelayMs, MAX_RETRY_BACKOFF_MS)
}

function isProviderUnavailableError(error) {
  const message = error instanceof Error ? error.message : String(error || '')
  return /credit balance is too low|insufficient credits|billing to upgrade|invalid api key|authentication failed/i.test(
    message,
  )
}

async function waitFor(predicate, timeoutMs, errorMessage) {
  const deadline = Date.now() + timeoutMs
  let lastError = null

  while (Date.now() < deadline) {
    try {
      if (await predicate()) {
        return
      }
    } catch (error) {
      lastError = error
    }
    await wait(250)
  }

  throw lastError || new Error(errorMessage)
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function providerKeyVariable(provider) {
  return `MARBLEOS_TEST_${provider.toUpperCase()}_API_KEY`
}

function providerPrereq(provider) {
  const keyName = providerKeyVariable(provider)
  if (provider !== 'chatgpt' && !process.env[keyName]) {
    return `${keyName} is required for ${provider} runs.`
  }
  return null
}

function isChatGptAuthError(error) {
  return (
    error instanceof Error &&
    error.message.includes('ChatGPT is not authenticated')
  )
}

async function runProviderSuite(options, provider, explicitAll) {
  const prereq = providerPrereq(provider)
  if (prereq && explicitAll) {
    return [{ provider, id: 'provider-prereq', status: 'skipped', message: prereq }]
  }
  if (prereq) {
    throw new Error(prereq)
  }

  const paths = getProviderPaths(options, provider)
  await prepareProviderDirectories(options, provider, paths)

  const app = new MarbleApp(options, provider, paths)
  const results = []

  try {
    await app.launch()
    try {
      await configureProvider(app, provider, options)
    } catch (error) {
      if (provider === 'chatgpt' && explicitAll && isChatGptAuthError(error)) {
        return [
          {
            provider,
            id: 'provider-prereq',
            status: 'skipped',
            message: error.message,
          },
        ]
      }
      throw error
    }

    if (options.setupOnly) {
      return [
        {
          provider,
          id: 'chatgpt-setup',
          status: 'passed',
          message: `ChatGPT auth is available in ${paths.logs}.`,
        },
      ]
    }

    await app.openWorkspaceViaUi()
    if (needsConnectedToolSetup(options)) {
      await configureConnectedTools(app)
    }
    const statuses = needsConnectedToolSetup(options)
      ? await app.invoke('codex:list-mcp-server-statuses')
      : []
    const scenarios = selectScenarios(options, provider, statuses)

    if (scenarios.length === 0) {
      return [{ provider, id: 'scenario-selection', status: 'skipped', message: 'No scenarios selected.' }]
    }

    for (let scenarioIndex = 0; scenarioIndex < scenarios.length; scenarioIndex += 1) {
      const scenario = scenarios[scenarioIndex]
      const startedAt = Date.now()
      let attempt = 1
      process.stdout.write(`[${provider}] RUN ${scenario.id} - ${scenario.label}\n`)
      try {
        let outcome = null
        while (true) {
          try {
            outcome = await runScenario(app, scenario, options)
            break
          } catch (error) {
            const retryLimit = getScenarioRetryLimit(scenario, error)
            const retryNumber = attempt
            if (retryNumber > retryLimit) {
              throw error
            }
            const delayMs = getScenarioRetryDelayMs(error, retryNumber)
            process.stdout.write(
              `[${provider}] RETRY ${scenario.id} ${retryNumber}/${retryLimit} in ${delayMs}ms after retryable error: ${error.message}\n`,
            )
            attempt += 1
            await wait(delayMs)
          }
        }
        results.push({
          provider,
          id: scenario.id,
          label: scenario.label,
          status: 'passed',
          durationMs: Date.now() - startedAt,
          ...outcome,
        })
        process.stdout.write(`[${provider}] PASS ${scenario.id} (${Date.now() - startedAt}ms)\n`)
      } catch (error) {
        if (explicitAll && isProviderUnavailableError(error)) {
          const message = error instanceof Error ? error.message : String(error)
          const skipped = scenarios.slice(scenarioIndex).map((remainingScenario) => ({
            provider,
            id: remainingScenario.id,
            label: remainingScenario.label,
            status: 'skipped',
            message: `Provider unavailable: ${message}`,
          }))
          results.push(...skipped)
          process.stdout.write(`[${provider}] SKIP remaining scenarios: ${message}\n`)
          break
        }

        results.push({
          provider,
          id: scenario.id,
          label: scenario.label,
          status: 'failed',
          durationMs: Date.now() - startedAt,
          message: error instanceof Error ? error.message : String(error),
        })
        process.stdout.write(`[${provider}] FAIL ${scenario.id}: ${error instanceof Error ? error.message : String(error)}\n`)
      }
    }
  } finally {
    await app.close()
  }

  return results
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const providers = providerList(options.provider)
  if (options.setupOnly && options.provider !== 'chatgpt') {
    throw new Error('ChatGPT setup requires --provider chatgpt.')
  }
  const explicitAll = options.provider === 'all'

  if (options.list) {
    for (const scenario of listableScenarios(options, providers)) {
      console.log(`${scenario.id}\t${scenario.label}`)
    }
    if (needsRuntimeMcpDiscovery(options)) {
      console.log('Zapier and generic MCP scenarios are discovered from live MCP status at runtime.')
    }
    return
  }

  const allResults = []
  for (const provider of providers) {
    const results = await runProviderSuite(options, provider, explicitAll)
    allResults.push(...results)
  }

  const failed = allResults.filter((result) => result.status === 'failed')
  const skipped = allResults.filter((result) => result.status === 'skipped')
  const passed = allResults.filter((result) => result.status === 'passed')

  console.log('\nModel/tool integration summary')
  for (const result of allResults) {
    const suffix = result.logPath ? ` log=${result.logPath}` : result.message ? ` ${result.message}` : ''
    console.log(`${result.status.toUpperCase()} ${result.provider} ${result.id}${suffix}`)
  }
  console.log(`\nPassed: ${passed.length}  Failed: ${failed.length}  Skipped: ${skipped.length}`)

  if (failed.length > 0) {
    process.exitCode = 1
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : String(error))
  process.exitCode = 1
})
