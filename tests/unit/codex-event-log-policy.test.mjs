import assert from 'node:assert/strict'
import test from 'node:test'

import {
  codexAppServerEntryForDisk,
  codexRunEventForDisk,
  isCodexStreamingEventMethod,
} from '../../electron/codex-event-log-policy.mjs'

test('recognizes streamed text, tool output, and file updates', () => {
  assert.equal(isCodexStreamingEventMethod('item/agentMessage/delta'), true)
  assert.equal(
    isCodexStreamingEventMethod('item/commandExecution/outputDelta'),
    true,
  )
  assert.equal(
    isCodexStreamingEventMethod('item/fileChange/patchUpdated'),
    true,
  )
  assert.equal(isCodexStreamingEventMethod('turn/diff/updated'), true)
  assert.equal(isCodexStreamingEventMethod('item/completed'), false)
})

test('keeps unfinished streamed output in the run transcript without duplicating the global log', () => {
  const parsed = {
    method: 'item/agentMessage/delta',
    params: {
      threadId: 'thread-1',
      turnId: 'turn-1',
      delta: 'partial response',
    },
  }
  const entry = {
    direction: 'stdout',
    raw: JSON.stringify(parsed),
  }
  const runEvent = {
    raw: entry.raw,
    parsed,
    timestamp: '2026-07-28T00:00:00.000Z',
  }

  assert.equal(codexAppServerEntryForDisk(entry, parsed, 'run-1'), null)
  assert.deepEqual(codexRunEventForDisk(runEvent), { parsed, timestamp: runEvent.timestamp })
})

test('stores one structured copy of a completed run event', () => {
  const parsed = {
    method: 'item/completed',
    params: {
      threadId: 'thread-1',
      turnId: 'turn-1',
      item: {
        type: 'agentMessage',
        text: 'completed response',
      },
    },
  }
  const event = {
    raw: JSON.stringify(parsed),
    parsed,
    timestamp: '2026-07-28T00:00:00.000Z',
  }

  const diskEvent = codexRunEventForDisk(event)

  assert.deepEqual(diskEvent, {
    parsed,
    timestamp: '2026-07-28T00:00:00.000Z',
  })
  assert.equal(event.raw, JSON.stringify(parsed))
})

test('writes compact metadata to the global app-server log', () => {
  const parsed = {
    method: 'item/completed',
    params: {
      threadId: 'thread-1',
      turnId: 'turn-1',
      item: {
        type: 'agentMessage',
        text: 'response text that must not be duplicated',
      },
    },
  }
  const raw = JSON.stringify(parsed)

  assert.deepEqual(
    codexAppServerEntryForDisk(
      {
        direction: 'stdout',
        raw,
      },
      parsed,
      'run-1',
    ),
    {
      direction: 'stdout',
      method: 'item/completed',
      runId: 'run-1',
      payloadBytes: Buffer.byteLength(raw, 'utf8'),
      threadId: 'thread-1',
      turnId: 'turn-1',
      itemType: 'agentMessage',
    },
  )
})

test('retains complete errors and non-stdout diagnostics', () => {
  const parsed = {
    method: 'turn/completed',
    params: {
      threadId: 'thread-1',
      turn: {
        error: {
          message: 'provider failed',
        },
      },
    },
  }
  const entry = {
    direction: 'stdout',
    raw: JSON.stringify(parsed),
  }
  const stderrEntry = {
    direction: 'stderr',
    raw: 'stderr details',
  }

  assert.equal(codexAppServerEntryForDisk(entry, parsed, 'run-1'), entry)
  assert.equal(codexAppServerEntryForDisk(stderrEntry, null, null), stderrEntry)
})
