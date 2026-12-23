import assert from 'node:assert/strict'
import { EventEmitter, once } from 'node:events'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import vm from 'node:vm'
import { createWidgetDemoMode, WIDGET_DEMO_SURFACES } from '../../electron/widget-demo-mode.mjs'
import { normalizeBuiltinPromptGroupIds } from '../../electron/workflow-builtins.mjs'
import { assertNativeWebSearchSupported, NATIVE_WEB_SEARCH_BUILTIN_ID } from '../../shared/native-web-search.js'

import {
  buildDynamicToolErrorResponse,
  buildAppServerThreadRuntimeParams,
  findDynamicToolCallOwner,
  normalizeDynamicToolCallResponse,
  resolveAppServerThreadId,
  shouldRequestAppServerThreadResume,
} from '../../electron/codex-app-server-dynamic-tools.mjs'

const source = readFileSync(new URL('../../electron/main.mjs', import.meta.url), 'utf8')
const functionNames = [
  'startCodexAppServerRun', 'startPreparedCodexAppServerRun',
  'assertCodexRunStartNotStopped', 'runTalkCustomWidgetCodex',
  'runTalkCustomWidgetBuilderTurn', 'requestTalkCustomWidgetRendererToolCall',
  'captureTalkCustomWidgetPreview',
  'handleDynamicToolCall', 'registerActiveAppServerRun',
  'unregisterActiveAppServerRun', 'findActiveAppServerRun',
  'getAllActiveAppServerRuns', 'stopCodexRun', 'interruptActiveAppServerRun',
  'attachRunCompletionPromise', 'finalizeStoppedRunContext', 'finalizeRunLifecycle',
  'requireIdleCodexRun', 'hasBlockingCodexRun',
  'isStoppedCodexRunReadyForRelease', 'releaseStoppedCodexRunsForIdleAction',
  'releaseCustomWidgetThread', 'retainCustomWidgetBuilderThread',
  'forgetCustomWidgetBuilderThread', 'releaseTalkCustomWidgetBuilderThread',
  'buildAppServerThreadModelOverrides', 'buildAppServerThreadStartParams',
  'buildAppServerThreadResumeParams', 'buildAppServerTurnModelOverrides',
  'buildAppServerTurnStartParams', 'buildAppServerTextInput',
  'resolveCodexAppServerModel', 'resolveCodexAppServerModelProvider', 'isGptAiConnection',
  'normalizeHiddenRunImages', 'normalizeCodexHiddenImageMimeType', 'normalizeOptionalImageString',
  'normalizeOptionalPositiveNumber', 'getBase64ByteSize', 'isPastedCodexRunImage',
  'buildCodexPastedImageCaption', 'formatCodexPastedImageDetails',
]
const startupSource = functionNames.map((name) => {
  const start = source.search(new RegExp(`^(?:async )?function ${name}\\(`, 'm'))
  const end = source.indexOf('\n}\n', start)
  assert.ok(start >= 0 && end > start, `Missing function ${name}`)
  return source.slice(start, end + 2)
}).join('\n')

function deferred() {
  let resolve
  let reject
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

function createHarness(pauseAt, providerId = 'marble') {
  const gate = deferred()
  const entered = deferred()
  const requests = []
  const requestPayloads = []
  const providerRequests = []
  const cleanupErrors = []
  const turnStarted = deferred()
  const turns = new EventEmitter()
  const rendererCalls = []
  const toolResponses = []
  const completions = []
  const events = []
  const chatGptSession = new AbortController().signal
  const connection = { providerId, providerMode: 'managed', authMethod: 'managed' }
  const waitAt = async (stage, result) => {
    if (stage === pauseAt) {
      entered.resolve()
      await gate.promise
    }
    return result
  }
  let nextId = 0
  let nextThreadId = 0
  const context = vm.createContext({
    Set, Error,
    widgetDemoMode: createWidgetDemoMode({ isPackaged: () => false }),
    WIDGET_DEMO_SURFACES,
    console: { info() {}, warn() {} },
    settings: { currentWorkspaceRoot: '/fixture/workspace', aiConnection: connection, reasoningEffort: 'high' },
    CODEX_SESSION_TRANSPORT_APP_SERVER: 'app-server',
    CODEX_RUNTIME_READINESS_COMMANDS: 'commands',
    DEFAULT_SANDBOX_MODE: 'workspace-write',
    USER_STOPPED_CODEX_RUN_MESSAGE: 'Run stopped by the user.',
    activeAppServerRunsByRunId: new Map(),
    activeAppServerRunsByThreadId: new Map(),
    activeAppServerRunsByLaneId: new Map(),
    pendingAppServerRunStarts: new Map(),
    pendingCustomWidgetRendererToolCalls: new Map(),
    customWidgetBuilderThreads: new Map(),
    isolatedCodexRuns: new Map(),
    getChatGptInferenceSession: () => chatGptSession,
    codexAppServerClient: { chatGptSession, aiConnection: { providerId: 'marble' }, child: { stdin: { destroyed: false } } },
    randomUUID: () => `id-${++nextId}`,
    NATIVE_WEB_SEARCH_BUILTIN_ID,
    readManagedComposioStartupSyncEvent: async () => ({ error: null }),
    readTalkAttachmentImagesForCodex: () => waitAt('attachments', []),
    hasComposioKey: () => true,
    buildCustomWidgetBuilderDynamicTools: () => [{ name: 'get_active_widget' }],
    buildCustomWidgetBuilderDeveloperInstructions: () => '',
    buildCodexDeveloperInstructions: () => '',
    normalizeBuiltinPromptGroupIds,
    normalizeBuiltinPromptGroupIdsForPrompt: (ids) => ids,
    requireConfiguredAiConnection: (ids, requestedProvider) => {
      providerRequests.push(requestedProvider)
      assertNativeWebSearchSupported(ids, requestedProvider)
      return waitAt('connection', {
        aiConnection: { ...connection, providerId: requestedProvider },
      })
    },
    normalizeCodexRunMode: (value) => value,
    resolveAppServerThreadId,
    shouldRequestAppServerThreadResume,
    normalizeTaskOutputDirectoryRelativePath: () => null,
    ensureCodexAppServer: async () => ({
      codexStatus: { path: '/fixture/codex' }, commandArgs: [], aiConnection: connection,
    }),
    resolveCodexSkillInputItems: async () => [],
    ensureManagedComposioMcpRegistration: async () => {},
    buildCodexCommandPreview: () => 'fixture-codex',
    prepareCodexTaskDirectories: async () => ({}),
    CODEX_APP_SERVER_APPROVAL_PARAMS: { approvalPolicy: 'never', approvalsReviewer: 'user' },
    buildAppServerThreadRuntimeParams,
    resolveChatGptCodexModel: () => 'plan-model',
    resolveCodexClaudeModel: () => 'claude-model',
    DEFAULT_OPENAI_CODEX_MODEL: 'openai-model',
    OPENAI_KEY_PROVIDER_ID: 'openai-key',
    CHATGPT_PLAN_PROVIDER_ID: 'chatgpt-plan',
    CLAUDE_PROXY_CODEX_PROVIDER_ID: 'anthropic',
    buildAppServerSandboxPolicy: (sandbox) => ({ type: sandbox }),
    PASTED_CHAT_IMAGE_SOURCE: 'pasted-chat-image',
    CODEX_HIDDEN_IMAGE_LIMIT: 16,
    CODEX_HIDDEN_IMAGE_DATA_URL_PATTERN: /^data:(image\/png);base64,(.+)$/,
    buildCodexTurnPromptParts: (prompt) => ({ contextText: 'Context', userRequestText: prompt }),
    buildCodexTurnTextPrompt: (prompt) => prompt,
    emitRunEvent: (run, event) => {
      events.push(event)
      run.onEvent?.(event)
    },
    buildCodexRunAuthDiagnostic: () => ({}),
    buildCodexRunHiddenContext: () => '',
    sendAppServerRequest: async (method, params, options) => {
      requests.push(method)
      requestPayloads.push({ method, params, options })
      if (method === 'thread/start') return waitAt('thread', { thread: { id: `thread-${++nextThreadId}` } })
      if (method === 'turn/start') {
        turnStarted.resolve(params.threadId)
        turns.emit('started', params.threadId)
        return waitAt('turn', { turn: { id: 'turn-1' } })
      }
      if (method === 'thread/unsubscribe') return { status: 'unsubscribed' }
      if (method === 'turn/interrupt') {
        const run = context.activeAppServerRunsByThreadId.get(params.threadId)
        context.unregisterActiveAppServerRun(run)
        context.finalizeStoppedRunContext(run, run.stopMessage, { completeSilently: run.completeSilently })
        return {}
      }
      assert.fail(`Unexpected request: ${method}`)
    },
    didCustomFeedWidgetUseSelectedConnection: () => false,
    getCustomFeedWidgetAssistantText: () => '',
    sendAppServerResponse: (_id, response) => toolResponses.push(response),
    findDynamicToolCallOwner,
    normalizeDynamicToolCallResponse,
    buildDynamicToolErrorResponse,
    appendStructuredLog: (_path, { event }) => {
      if (event.type === 'session.finished') completions.push(event)
    },
    getCodexRunLogPath: (runId) => runId,
    logWriteQueue: Promise.resolve(),
    protectedRunLogPaths: new Set(),
    cleanupTempFiles: async () => {},
    emitChatGptReauthErrorIfNeeded: () => false,
    logMainError: (error, details) => cleanupErrors.push({ error, details }),
  })
  vm.runInContext(startupSource, context)
  const sender = Object.assign(new EventEmitter(), {
    isDestroyed: () => false,
    send: (...args) => rendererCalls.push(args),
  })
  return {
    context, gate, entered, requests, rendererCalls, toolResponses, completions, events,
    sender, requestPayloads, providerRequests, cleanupErrors,
    turnStarted: turnStarted.promise,
    nextTurn: () => once(turns, 'started').then(([threadId]) => threadId),
    finish: (threadId, success = true) => {
      const run = context.activeAppServerRunsByThreadId.get(threadId)
      assert.ok(run, `Expected an active run for ${threadId}`)
      context.unregisterActiveAppServerRun(run)
      context.finalizeRunLifecycle(run, { success, exitCode: success ? 0 : 1 })
    },
    widget: (overrides = {}) => context.runTalkCustomWidgetCodex({
      prompt: 'Find updates', connections: [], sender,
      surface: 'talk_custom_feed_widget',
      ...overrides,
    }),
    start: () => context.runTalkCustomWidgetBuilderTurn({
      runId: 'builder-1', threadId: null, message: 'Show my inbox', attachments: [],
    }, sender),
    stop: (options = {}) => context.stopCodexRun('builder-1', {
      completeSilently: true, finalizeImmediately: true, ...options,
    }),
  }
}

test('only the active builder renderer can capture its widget preview', async () => {
  const harness = createHarness(null)
  const { context, sender } = harness
  const writes = []
  context.path = path
  context.getCodexHomePath = () => '/fixture/home'
  context.fsp = {
    mkdir: async () => {},
    writeFile: async (file, bytes) => writes.push({ file, bytes }),
  }
  const png = Buffer.from('preview')
  sender.capturePage = async (bounds) => {
    assert.deepEqual({ ...bounds }, { x: 1, y: 2, width: 31, height: 41 })
    return {
      isEmpty: () => false,
      getSize: () => ({ width: 31, height: 41 }),
      toPNG: () => png,
    }
  }
  const result = harness.start()
  const threadId = await harness.turnStarted
  const input = { runId: 'builder-1', x: 1.2, y: 2.5, width: 30.5, height: 40.1 }
  await assert.rejects(context.captureTalkCustomWidgetPreview(input, {}), /no longer active/)
  const preview = await context.captureTalkCustomWidgetPreview(input, sender)
  assert.deepEqual(writes, [{ file: preview.filePath, bytes: png }])
  assert.ok(context.activeAppServerRunsByRunId.get(input.runId).temporaryFilePaths.includes(preview.filePath))
  harness.finish(threadId)
  await result
  await assert.rejects(context.captureTalkCustomWidgetPreview(input, sender), /no longer active/)
})

test('a missing instruction stops startup before creating or resuming a thread', async () => {
  const { context, requests } = createHarness(null)
  context.resolveCodexSkillInputItems = async (_cwd, names) => {
    assert.deepEqual(names, ['missing'])
    throw new Error('Instruction unavailable')
  }
  for (const explicitThreadId of [null, 'existing-thread']) {
    await assert.rejects(context.startCodexAppServerRun({
      prompt: 'Summarize the notes',
      workspaceRoot: '/fixture/workspace',
      requestedSkillNames: ['missing'],
      explicitThreadId,
      persistSession: Boolean(explicitThreadId),
    }), /Instruction unavailable/)
    assert.deepEqual(requests, [])
    assert.equal(context.activeAppServerRunsByRunId.size, 0)
    assert.equal(context.pendingAppServerRunStarts.size, 0)
  }
})

for (const pauseAt of ['attachments', 'connection', 'thread']) {
  test(`closing the workshop during ${pauseAt} startup prevents a turn`, async () => {
    const harness = createHarness(pauseAt)
    const startResult = harness.start().then(
      (value) => ({ value }),
      (error) => ({ error }),
    )
    await harness.entered.promise
    const stopped = harness.stop()
    harness.gate.resolve()
    const [result, stopResult] = await Promise.all([startResult, stopped])
    const threadId = harness.events.find((event) => event.type === 'session.started')?.threadId
    if (threadId) await harness.context.releaseTalkCustomWidgetBuilderThread({ threadId }, harness.sender)

    assert.match(result.error?.message, /Run stopped by the user/)
    assert.equal(stopResult.stoppedCount, 1)
    assert.equal(harness.requests.includes('turn/start'), false)
    assert.equal(harness.requests.includes('turn/interrupt'), false)
    assert.equal(harness.context.pendingAppServerRunStarts.size, 0)
    assert.equal(harness.context.activeAppServerRunsByRunId.size, 0)
    assert.equal(harness.completions.length, 1)
    assert.equal(harness.completions[0].success, true)
    assert.equal(harness.events.at(-1).type, 'session.complete')
    assert.equal(harness.requests.filter((method) => method === 'thread/unsubscribe').length,
      pauseAt === 'thread' ? 1 : 0)
    assert.equal(harness.context.customWidgetBuilderThreads.size, 0)
    assert.doesNotThrow(() => harness.context.requireIdleCodexRun('Installing a curated app'))

    harness.context.handleDynamicToolCall({
      id: 7, method: 'item/tool/call',
      params: { threadId: 'thread-1', tool: 'get_active_widget', arguments: {} },
    }, harness.context.codexAppServerClient)
    assert.equal(harness.rendererCalls.length, 0)
    assert.equal(harness.toolResponses.at(-1).success, false)
    assert.equal(harness.context.pendingCustomWidgetRendererToolCalls.size, 0)
  })
}

test('stopping a turn already being started still interrupts that turn', async () => {
  const harness = createHarness('turn')
  const result = harness.start()
  await harness.entered.promise
  assert.equal(harness.events.find((event) => event.type === 'session.started').threadId, 'thread-1')
  const stopped = harness.stop()
  harness.gate.resolve()
  const [started, stopResult] = await Promise.all([result, stopped])

  assert.equal(started.threadId, 'thread-1')
  assert.equal(stopResult.stoppedCount, 1)
  assert.deepEqual(harness.requests, ['thread/start', 'turn/start', 'turn/interrupt'])
  assert.equal(harness.context.pendingAppServerRunStarts.size, 0)
  assert.equal(harness.context.activeAppServerRunsByRunId.size, 0)
  assert.equal(harness.completions.length, 1)
})

test('a cancelled non-silent startup rejects once and releases its completion', async () => {
  const harness = createHarness('thread')
  const result = assert.rejects(harness.start(), /Run stopped by the user/)
  await harness.entered.promise
  const stopped = harness.stop({ completeSilently: false })
  harness.gate.resolve()
  await Promise.all([result, stopped])

  assert.equal(harness.completions.length, 1)
  assert.equal(harness.completions[0].success, false)
  assert.equal(harness.events.at(-1).type, 'session.error')
})

test('a startup failure does not leave a second rejected widget completion promise', async () => {
  const harness = createHarness('turn')
  const result = assert.rejects(harness.start(), /Turn request failed/)
  await harness.entered.promise
  harness.gate.reject(new Error('Turn request failed'))
  await result

  assert.equal(harness.context.pendingAppServerRunStarts.size, 0)
  assert.equal(harness.context.activeAppServerRunsByRunId.size, 0)
  assert.equal(harness.completions.length, 1)
  assert.equal(harness.completions[0].success, false)
  assert.equal(harness.requests.filter((method) => method === 'thread/unsubscribe').length, 0)
  const threadId = harness.events.find((event) => event.type === 'session.started').threadId
  await harness.context.releaseTalkCustomWidgetBuilderThread({ threadId }, harness.sender)
  assert.equal(harness.requests.at(-1), 'thread/unsubscribe')
})

async function completeWidget(harness, options = {}) {
  const nextTurn = harness.nextTurn()
  const result = harness.widget(options)
  const threadId = await nextTurn
  harness.finish(threadId)
  return result
}

for (const [providerId, model, modelProvider] of [
  ['marble', 'plan-model', 'chatgpt-plan'],
  ['openai', 'openai-model', 'openai-key'],
  ['claude', 'claude-model', 'anthropic'],
]) {
  for (const surface of [
    'talk_custom_widget_builder',
    'talk_custom_widget_recommendations',
    'talk_custom_feed_widget',
    'talk_custom_widget_question',
  ]) {
    test(`${surface} uses the selected ${providerId} model`, async () => {
      const harness = createHarness(null, providerId)
      await completeWidget(harness, { surface })
      assert.deepEqual(harness.providerRequests, [providerId])
      const start = harness.requestPayloads.find(({ method }) => method === 'thread/start').params
      const turn = harness.requestPayloads.find(({ method }) => method === 'turn/start').params
      assert.equal(start.modelProvider, modelProvider)
      assert.equal(start.model, model)
      assert.equal(start.ephemeral, true)
      assert.equal(turn.model, model)
      assert.equal(turn.effort, providerId === 'claude' ? undefined : 'high')
      if (surface === 'talk_custom_widget_builder' || surface === 'talk_custom_widget_recommendations') {
        await completeWidget(harness, { surface, explicitThreadId: turn.threadId })
        const followup = harness.requestPayloads.at(-1).params
        assert.equal(followup.threadId, turn.threadId)
        assert.equal(followup.model, model)
      }
    })
  }
}

for (const providerId of ['marble', 'openai']) {
  test(`web search refreshes stay on the selected ${providerId} connection`, async () => {
    const harness = createHarness(null, providerId)
    await completeWidget(harness, { connections: [{ id: NATIVE_WEB_SEARCH_BUILTIN_ID }] })
    assert.deepEqual(harness.providerRequests, [providerId])
    assert.equal(harness.events.find((event) => event.type === 'session.started').providerId, providerId)
    assert.deepEqual(harness.requests, ['thread/start', 'turn/start', 'thread/unsubscribe'])
  })
}

test('a pasted image keeps its position after another task image in a widget turn', async () => {
  const harness = createHarness(null)
  const first = 'data:image/png;base64,YQ=='
  const pasted = 'data:image/png;base64,Yg=='
  await completeWidget(harness, {
    hiddenImages: [
      { dataUrl: first },
      { dataUrl: pasted, source: 'pasted-chat-image', path: '/fixture/paste.png' },
    ],
  })
  const { input } = harness.requestPayloads.find(({ method }) => method === 'turn/start').params
  assert.deepEqual(Array.from(input, (item) => item.type), ['text', 'image', 'text', 'image', 'text'])
  assert.equal(input[1].url, first)
  assert.match(input[2].text, /Pasted image 2:/)
  assert.match(input[2].text, /paste\.png/)
  assert.equal(input[3].url, pasted)
})

for (const surface of ['talk_custom_feed_widget', 'talk_custom_widget_question']) {
  test(`${surface} releases each completed thread without touching another task`, async () => {
    const harness = createHarness(null)
    const unrelated = { runId: 'other-run', threadId: 'other-thread', finalized: false }
    harness.context.activeAppServerRunsByRunId.set(unrelated.runId, unrelated)
    harness.context.activeAppServerRunsByThreadId.set(unrelated.threadId, unrelated)
    await completeWidget(harness, { surface })
    await completeWidget(harness, { surface })

    const cleanup = harness.requestPayloads.filter((request) => request.method === 'thread/unsubscribe')
    assert.deepEqual(cleanup.map((request) => request.params.threadId), ['thread-1', 'thread-2'])
    assert.ok(cleanup.every((request) => request.options.client === harness.context.codexAppServerClient))
    assert.equal(harness.context.activeAppServerRunsByRunId.get('other-run'), unrelated)
    assert.equal(unrelated.finalized, false)
    assert.equal(harness.context.customWidgetBuilderThreads.size, 0)
  })
}

test('a failed disposable turn releases its thread', async () => {
  const harness = createHarness(null)
  const nextTurn = harness.nextTurn()
  const rejected = assert.rejects(harness.widget(), /could not complete/)
  harness.finish(await nextTurn, false)
  await rejected
  assert.equal(harness.requests.at(-1), 'thread/unsubscribe')
})

test('a cancelled disposable turn releases its thread after interruption', async () => {
  const harness = createHarness(null)
  const result = harness.widget({ requestedRunId: 'builder-1' })
  await harness.turnStarted
  await harness.stop()
  await result
  assert.deepEqual(harness.requests, ['thread/start', 'turn/start', 'turn/interrupt', 'thread/unsubscribe'])
})

for (const surface of ['talk_custom_widget_builder', 'talk_custom_widget_recommendations']) {
  test(`${surface} keeps its thread across failed follow-ups and releases it once on close`, async () => {
    const harness = createHarness(null)
    const first = await completeWidget(harness, { surface })
    const nextTurn = harness.nextTurn()
    const failedFollowup = assert.rejects(
      harness.widget({ surface, explicitThreadId: first.threadId }), /could not complete/,
    )
    harness.finish(await nextTurn, false)
    await failedFollowup
    await completeWidget(harness, { surface, explicitThreadId: first.threadId })

    assert.deepEqual(harness.requests, ['thread/start', 'turn/start', 'turn/start', 'turn/start'])
    assert.equal(harness.context.customWidgetBuilderThreads.size, 1)
    assert.equal(harness.sender.listenerCount('destroyed'), 1)
    const ignored = await harness.context.releaseTalkCustomWidgetBuilderThread({ threadId: first.threadId }, {})
    assert.equal(ignored.released, false)
    const closed = await harness.context.releaseTalkCustomWidgetBuilderThread({ threadId: first.threadId }, harness.sender)
    assert.equal(closed.released, true)
    await harness.context.releaseTalkCustomWidgetBuilderThread({ threadId: first.threadId }, harness.sender)
    assert.equal(harness.requests.filter((method) => method === 'thread/unsubscribe').length, 1)
    assert.equal(harness.context.customWidgetBuilderThreads.size, 0)
    assert.equal(harness.sender.listenerCount('destroyed'), 0)
  })
}

test('closing an active builder waits for interruption before releasing the thread', async () => {
  const harness = createHarness(null)
  const result = harness.widget({ surface: 'talk_custom_widget_builder' })
  const threadId = await harness.turnStarted
  await Promise.all([
    harness.context.releaseTalkCustomWidgetBuilderThread({ threadId }, harness.sender),
    harness.context.releaseTalkCustomWidgetBuilderThread({ threadId }, harness.sender),
  ])
  await result
  assert.deepEqual(harness.requests, ['thread/start', 'turn/start', 'turn/interrupt', 'thread/unsubscribe'])
  assert.equal(harness.context.customWidgetBuilderThreads.size, 0)
})

test('a destroyed renderer releases its completed builder thread', async () => {
  const harness = createHarness(null)
  await completeWidget(harness, { surface: 'talk_custom_widget_builder' })
  harness.sender.emit('destroyed')
  await new Promise(setImmediate)
  assert.equal(harness.requests.at(-1), 'thread/unsubscribe')
  assert.equal(harness.context.customWidgetBuilderThreads.size, 0)
})

test('a renderer destroyed before thread creation prevents a turn and releases the new thread', async () => {
  const harness = createHarness(null)
  harness.sender.isDestroyed = () => true
  await assert.rejects(
    harness.widget({ surface: 'talk_custom_widget_builder' }), /workshop is no longer open/,
  )
  assert.deepEqual(harness.requests, ['thread/start', 'thread/unsubscribe'])
  assert.equal(harness.context.customWidgetBuilderThreads.size, 0)
})

test('old widget cleanup does not address a replacement app-server', async () => {
  const harness = createHarness(null)
  const result = harness.widget()
  const threadId = await harness.turnStarted
  harness.context.codexAppServerClient = { replacement: true }
  harness.finish(threadId)
  await result
  assert.deepEqual(harness.requests, ['thread/start', 'turn/start'])
})

test('a cleanup transport error is reported without discarding the completed result', async () => {
  const harness = createHarness(null)
  const send = harness.context.sendAppServerRequest
  harness.context.sendAppServerRequest = (method, ...args) => {
    if (method === 'thread/unsubscribe') throw new Error('Fixture transport closed')
    return send(method, ...args)
  }
  const result = await completeWidget(harness)
  assert.equal(result.threadId, 'thread-1')
  assert.equal(harness.cleanupErrors.length, 1)
  assert.match(harness.cleanupErrors[0].error.message, /transport closed/)
})

for (const surface of ['talk_custom_widget_builder', 'talk_custom_widget_recommendations']) {
  test(`${surface} retains a first failed turn after its thread ID was emitted`, async () => {
    const harness = createHarness(null)
    const result = harness.widget({ surface })
    const threadId = await harness.turnStarted
    harness.finish(threadId, false)
    await assert.rejects(result)
    assert.equal(harness.context.customWidgetBuilderThreads.size, 1)
    assert.equal(harness.requests.includes('thread/unsubscribe'), false)
    await completeWidget(harness, { surface, explicitThreadId: threadId })
    assert.equal(harness.requests.filter((method) => method === 'thread/start').length, 1)
    await harness.context.releaseTalkCustomWidgetBuilderThread({ threadId }, harness.sender)
    assert.equal(harness.requests.at(-1), 'thread/unsubscribe')
  })
}
