import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

import {
  buildAppServerThreadRuntimeParams,
  buildDynamicToolErrorResponse,
  findDynamicToolCallOwner,
  normalizeDynamicToolCallResponse,
  resolveAppServerThreadId,
  shouldRequestAppServerThreadResume,
} from '../../electron/codex-app-server-dynamic-tools.mjs'

function createResponseHarness() {
  const source = readFileSync(new URL('../../electron/main.mjs', import.meta.url), 'utf8')
  const writes = []
  const records = []
  const client = { child: { stdin: { write: (line) => writes.push(JSON.parse(line)) } } }
  const owner = {
    runId: 'widget-run',
    dynamicToolNames: new Set(['replace_active_widget']),
    onDynamicToolCall: async () => ({ contentItems: [], success: true }),
  }
  const context = vm.createContext({
    codexAppServerClient: { child: { stdin: { write: () => assert.fail('Wrong client') } } },
    activeAppServerRunsByThreadId: new Map([['widget-thread', owner]]),
    recordRunEvent: (run, event) => records.push({ run, event }),
    logCodexAppServer: () => {},
    serializeLogValue: (value) => value,
    findDynamicToolCallOwner,
    normalizeDynamicToolCallResponse,
    buildDynamicToolErrorResponse,
    buildUnsupportedAppServerServerRequestError: () => ({ code: -32601 }),
  })
  for (const [start, end] of [
    ['function sendAppServerResponse(', 'const APP_SERVER_SERVER_REQUEST_METHODS'],
    ['function sendUnsupportedAppServerServerRequestResponse(', 'function handleAppServerServerRequest('],
  ]) {
    vm.runInContext(source.slice(source.indexOf(start), source.indexOf(end)), context)
  }
  return { context, client, owner, writes, records }
}

test('server replies use the originating client and retain their run attribution', () => {
  const { context, client, owner, writes, records } = createResponseHarness()
  context.sendUnsupportedAppServerServerRequestResponse(
    { id: 42, method: 'item/commandExecution/requestApproval' }, client, owner,
  )
  assert.deepEqual(writes, [{ id: 42, result: { decision: 'cancel' } }])
  assert.equal(records.length, 1)
  assert.equal(records[0].run, owner)
  assert.equal(records[0].event.type, 'app-server.response')
})

test('widget tool replies stay on their original client and appear in the run transcript', async () => {
  const { context, client, owner, writes, records } = createResponseHarness()
  context.handleDynamicToolCall({
    id: 43,
    method: 'item/tool/call',
    params: { threadId: 'widget-thread', tool: 'replace_active_widget' },
  }, client)
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(writes.length, 1)
  assert.equal(writes[0].id, 43)
  assert.equal(writes[0].result.success, true)
  assert.equal(records.length, 1)
  assert.equal(records[0].run, owner)
  assert.equal(records[0].event.parsed.id, 43)
})

test('explicit app-server thread IDs select temporary conversations', () => {
  assert.equal(
    resolveAppServerThreadId({
      explicitThreadId: 'builder-thread',
      persistSession: false,
      storedSessionId: 'stored-thread',
    }),
    'builder-thread',
  )
  assert.equal(
    resolveAppServerThreadId({
      explicitThreadId: null,
      persistSession: false,
      storedSessionId: 'stored-thread',
    }),
    null,
  )
})

test('temporary app-server threads start as ephemeral with dynamic tools', () => {
  const dynamicTools = [{ type: 'function', name: 'replace_active_widget' }]
  assert.deepEqual(
    buildAppServerThreadRuntimeParams({
      dynamicTools,
      persistSession: false,
    }),
    { ephemeral: true, dynamicTools },
  )
})

test('live temporary threads continue without requesting a stored resume', () => {
  assert.equal(
    shouldRequestAppServerThreadResume({
      threadId: 'builder-thread',
      explicitThreadId: 'builder-thread',
      persistSession: false,
    }),
    false,
  )
  assert.equal(
    shouldRequestAppServerThreadResume({
      threadId: 'saved-thread',
      explicitThreadId: null,
      persistSession: true,
    }),
    true,
  )
  assert.equal(
    shouldRequestAppServerThreadResume({
      threadId: null,
      explicitThreadId: null,
      persistSession: true,
    }),
    false,
  )
})

test('dynamic calls route only to the run that owns the exact thread and tool', () => {
  const handler = () => undefined
  const owner = {
    dynamicToolNames: new Set(['replace_active_widget']),
    onDynamicToolCall: handler,
  }
  const runsByThreadId = new Map([['thread-1', owner]])

  assert.equal(
    findDynamicToolCallOwner(
      {
        method: 'item/tool/call',
        params: {
          threadId: 'thread-1',
          tool: 'replace_active_widget',
        },
      },
      runsByThreadId,
    ),
    owner,
  )
  assert.equal(
    findDynamicToolCallOwner(
      {
        method: 'item/tool/call',
        params: { threadId: 'thread-2', tool: 'replace_active_widget' },
      },
      runsByThreadId,
    ),
    null,
  )
  assert.equal(
    findDynamicToolCallOwner(
      {
        method: 'item/tool/call',
        params: { threadId: 'thread-1', tool: 'submit_widget_result' },
      },
      runsByThreadId,
    ),
    null,
  )
})

test('dynamic tool responses keep only supported app-server content', () => {
  assert.deepEqual(
    normalizeDynamicToolCallResponse({
      success: true,
      contentItems: [
        { type: 'inputText', text: 'Updated.' },
        { type: 'inputImage', imageUrl: 'data:image/png;base64,abc' },
      ],
    }),
    {
      success: true,
      contentItems: [
        { type: 'inputText', text: 'Updated.' },
        { type: 'inputImage', imageUrl: 'data:image/png;base64,abc' },
      ],
    },
  )
  assert.throws(() =>
    normalizeDynamicToolCallResponse({
      success: true,
      contentItems: [{ type: 'outputText', text: 'Wrong protocol type.' }],
    }),
  )
  assert.equal(
    buildDynamicToolErrorResponse(new Error('Preview failed.')).contentItems[0]
      .text,
    'Preview failed.',
  )
})
