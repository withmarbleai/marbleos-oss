import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

import {
  resolveAppServerThreadId,
  shouldRequestAppServerThreadResume,
} from '../../electron/codex-app-server-dynamic-tools.mjs'
import {
  CODEX_RUNTIME_READINESS_AUTH,
  CODEX_RUNTIME_READINESS_COMMANDS,
  createCodexAppServerTerminationController,
} from '../../electron/codex-app-server-lifecycle.mjs'
import { assertNativeWebSearchSupported, NATIVE_WEB_SEARCH_BUILTIN_ID } from '../../shared/native-web-search.js'

const source = readFileSync(new URL('../../electron/main.mjs', import.meta.url), 'utf8')
const functionNames = [
  'startCodexAppServerRun',
  'startPreparedCodexAppServerRun',
  'assertCodexRunStartNotStopped',
  'requireConfiguredAiConnection',
  'buildCodexAppServerRuntimeKey',
  'getCodexAuthFingerprint',
  'ensureCodexAppServerUnlocked',
  'stopCodexAppServerBeforeReplacement',
  'teardownCodexAppServer',
  'rejectPendingAppServerRequests',
  'finalizeStoppedRunContext',
]
const startupSource = functionNames.map((name) => {
  const start = source.search(new RegExp(`^(?:async )?function ${name}\\(`, 'm'))
  const end = source.indexOf('\n}\n', start)
  assert.ok(start >= 0 && end > start, `Missing function ${name}`)
  return source.slice(start, end + 2)
}).join('\n')

function createHarness(providerId) {
  const activeRuns = new Map([
    ['task-A', { runId: 'task-A' }],
    ['task-B', { runId: 'task-B' }],
  ])
  const signals = []
  const events = []
  const completions = []
  const threadConnections = []
  const turnConnections = []
  const child = new EventEmitter()
  child.exitCode = child.signalCode = null
  child.kill = (signal) => {
    signals.push(signal)
    queueMicrotask(() => {
      child.signalCode = signal
      child.emit('close', null, signal)
    })
    return true
  }
  const connection = (id) => ({
    providerId: id,
    providerMode: 'openai',
    configured: true,
    authMethod: id === 'openai' || id === 'claude' ? 'api_key' : 'managed',
    proxyBaseUrl: `http://${id}.example.test/v1`,
  })
  const session = new AbortController()
  const chatGptSession = providerId === 'marble' ? session.signal : null
  const runningConnection = { ...connection(providerId) }
  let credential = 'fixture-credential'

  const context = vm.createContext({
    console: { info: () => {} },
    Error,
    settings: { aiConnection: { providerId } },
    createHash,
    getProviderKey: (id) => id === providerId ? credential : null,
    getChatGptInferenceSession: () => chatGptSession,
    getChatGptResponsesProxy: async () => ({ baseUrl: connection('marble').proxyBaseUrl }),
    resolveCodexAppServerModel: (ai) => ai.providerId + '-model',
    getAiConnectionSummary: (id = providerId) => connection(id),
    assertNativeWebSearchSupported,
    normalizeBuiltinPromptGroupIdsForPrompt: (ids) => ids,
    DEFAULT_SANDBOX_MODE: 'read-only',
    normalizeCodexRunMode: (value) => value,
    resolveAppServerThreadId,
    shouldRequestAppServerThreadResume,
    normalizeTaskOutputDirectoryRelativePath: () => null,
    CODEX_RUNTIME_READINESS_AUTH,
    CODEX_RUNTIME_READINESS_COMMANDS,
    normalizeCodexRuntimeReadinessMode: (value) => value,
    ensureCodexRuntimeReady: async () => {},
    ensureManagedCodexAuthState: async () => false,
    removeCodexPluginConfigSections: async () => false,
    ensureCodexRuntimeInstalled: async () => ({ path: '/fixture/codex' }),
    getAllActiveAppServerRuns: () => [...activeRuns.values()],
    ensureCodexClaudeProxy: async () => ({ baseUrl: connection('claude').proxyBaseUrl }),
    ensureCodexNetworkProxy: async () => {},
    DEFAULT_CHATGPT_CODEX_MODEL: 'chatgpt-model',
    DEFAULT_OPENAI_CODEX_MODEL: 'openai-model',
    getCodexHomePath: () => '/fixture/codex-home',
    CODEX_PROFILE_OVERRIDE: '',
    codexAppServerClosingClient: null,
    codexPendingMcpOauthLogins: new Map(),
    pendingAppServerRunStarts: new Map(),
    customWidgetBuilderThreads: new Map(),
    CODEX_APP_SERVER_DISCONNECTED_MESSAGE: 'Codex app-server disconnected.',
    registerActiveAppServerRun: (run) => activeRuns.set(run.runId, run),
    unregisterActiveAppServerRun: (run) => activeRuns.delete(run.runId),
    emitRunEvent: (run, event) => events.push({ runId: run.runId, ...event }),
    finalizeRunLifecycle: (run, result) => completions.push({ runId: run.runId, ...result }),
    logCodexAppServer: () => {},
    buildCodexAppServerArgs: () => [],
    buildBackgroundSpawnOptions: (value) => value,
    getCodexWorkingDirectory: () => '/fixture/workspace',
    buildCodexSpawnEnv: () => ({}),
    spawn: () => assert.fail('Starting another turn must not replace the running process'),
    resolveCodexSkillInputItems: async () => [],
    ensureManagedComposioMcpRegistration: async () => {},
    buildCodexCommandPreview: () => 'fixture-codex app-server',
    prepareCodexTaskDirectories: async () => ({}),
    buildAppServerThreadStartParams: (_root, _sandbox, aiConnection) => {
      threadConnections.push(aiConnection)
      return {}
    },
    buildAppServerTurnStartParams: (...args) => {
      turnConnections.push(args[10])
      return {}
    },
    sendAppServerRequest: async (method) => {
      if (method === 'thread/start') return { thread: { id: 'new-thread' } }
      assert.equal(method, 'turn/start')
      return { turn: { id: 'new-turn' } }
    },
    attachRunCompletionPromise: (run) => run,
    CODEX_SESSION_TRANSPORT_APP_SERVER: 'app-server',
    buildCodexRunAuthDiagnostic: () => ({}),
    normalizeHiddenRunImages: () => [],
    buildCodexRunHiddenContext: () => '',
    emitChatGptReauthErrorIfNeeded: () => false,
  })
  vm.runInContext(startupSource, context)
  const client = {
    chatGptSession,
    aiConnection: runningConnection,
    runtimeKey: context.buildCodexAppServerRuntimeKey(
      '/fixture/codex',
      providerId === 'openai' ? null : runningConnection.proxyBaseUrl,
      runningConnection,
    ),
    bundledSkillsReadyAtSpawn: true,
    pendingRequests: new Map(),
    ready: Promise.resolve(),
    commandArgs: [],
    terminationController: createCodexAppServerTerminationController(child),
  }
  context.codexAppServerClient = client
  context.ensureCodexAppServer = (caller, options) =>
    context.ensureCodexAppServerUnlocked(caller, options)

  return {
    activeRuns, signals, events, completions,
    threadConnections, turnConnections, runningConnection,
    rotateCredential: () => { credential = 'replacement-credential' },
    getClient: () => context.codexAppServerClient,
    client,
    start: (builtinGroupIds = []) => context.startCodexAppServerRun({
      prompt: 'Fixture request',
      requestedRunId: 'new-run',
      runMode: 'chat',
      workspaceRoot: '/fixture/workspace',
      persistSession: false,
      builtinGroupIds,
      widgetRun: { surface: 'talk_custom_feed_widget' },
    }),
  }
}

for (const providerId of ['marble', 'openai', 'claude']) {
  test('widgets preserve active tasks on ' + providerId, async () => {
    const harness = createHarness(providerId)
    await harness.start()

    assert.equal(harness.getClient(), harness.client)
    assert.deepEqual(harness.signals, [])
    assert.deepEqual(harness.completions, [])
    assert.deepEqual([...harness.activeRuns.keys()], ['task-A', 'task-B', 'new-run'])
    assert.equal(harness.activeRuns.get('new-run').aiProviderId, providerId)
    assert.deepEqual(harness.threadConnections, [harness.runningConnection])
    assert.deepEqual(harness.turnConnections, [harness.runningConnection])
  })

  test('rotating credentials during active tasks preserves the running process for ' + providerId, async () => {
    const harness = createHarness(providerId)
    harness.rotateCredential()
    if (providerId === 'marble') {
      await harness.start()
      assert.equal(harness.getClient(), harness.client)
      assert.deepEqual(harness.signals, [])
      assert.deepEqual(harness.turnConnections, [harness.runningConnection])
      return
    }
    await assert.rejects(harness.start(), /credentials changed/i)
    assert.equal(harness.getClient(), harness.client)
    assert.deepEqual(harness.signals, [])
    assert.deepEqual(harness.completions, [])
    assert.deepEqual([...harness.activeRuns.keys()], ['task-A', 'task-B'])
    assert.deepEqual(harness.threadConnections, [])
    assert.deepEqual(harness.turnConnections, [])
  })
}

test('Claude rejects native search without disrupting active tasks', async () => {
  const harness = createHarness('claude')
  await assert.rejects(harness.start([NATIVE_WEB_SEARCH_BUILTIN_ID]), /Google Search requires/)
  assert.deepEqual(harness.signals, [])
  assert.deepEqual(harness.turnConnections, [])
})
