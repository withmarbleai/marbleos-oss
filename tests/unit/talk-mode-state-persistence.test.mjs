import assert from 'node:assert/strict'
import test from 'node:test'

import {
  compactTalkModeStateEventForPersistence,
  compactTalkModeRunForPersistence,
  getTalkTaskCardActivitySignature,
  normalizeTalkModeTaskCardDisplayState,
  normalizeStoredTalkModeTaskCard,
} from '../../src/lib/talk-mode-state-persistence.ts'

function buildRun(events) {
  return {
    id: 'run-1',
    threadRootId: 'thread-1',
    workflowLabel: 'Audit positioning',
    appId: null,
    filePath: null,
    secondaryFilePath: null,
    fileContextKey: null,
    outputDirectoryRelativePath: 'marble-output/audit-positioning',
    prompt: 'Audit this positioning.',
    instructionSkills: [
      {
        name: 'brand-audit',
        displayName: 'Brand audit',
      },
    ],
    promptEdits: [],
    createdAt: '2026-06-22T12:00:00.000Z',
    status: 'completed',
    events,
  }
}

function buildAttachment() {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    displayName: 'Pasted image.png',
    mimeType: 'image/png',
    byteSize: 42,
    createdAt: '2026-06-22T12:00:00.000Z',
    source: 'pasted-chat-image',
  }
}

function buildTaskCard(overrides = {}) {
  return {
    cardId: 'task-1',
    threadRootId: 'thread-1',
    label: 'Audit positioning',
    summary: 'Check the current brand positioning.',
    prompt: 'Audit this positioning.',
    x: 320,
    y: 180,
    createdAtMs: 1782129600000,
    updatedAtMs: 1782129600000,
    ...overrides,
  }
}

test('Talk mode persistence drops app-server user image events and raw duplicates', () => {
  const imageDataUrl = `data:image/png;base64,${'a'.repeat(64)}`
  const attachment = buildAttachment()
  const run = buildRun([
    {
      type: 'agent.output',
      stream: 'stdout',
      raw: JSON.stringify({ url: imageDataUrl }),
      parsed: {
        jsonrpc: '2.0',
        method: 'item/completed',
        params: {
          item: {
            id: 'user-message-1',
            type: 'userMessage',
            content: [{ type: 'image', url: imageDataUrl }],
          },
        },
      },
      timestamp: '2026-06-22T12:00:01.000Z',
    },
    {
      type: 'agent.output',
      stream: 'stdout',
      raw: JSON.stringify({ duplicate: imageDataUrl }),
      parsed: {
        jsonrpc: '2.0',
        method: 'item/completed',
        params: {
          item: {
            id: 'assistant-message-1',
            type: 'agentMessage',
            text: 'Created the audit summary.',
          },
        },
      },
      timestamp: '2026-06-22T12:00:02.000Z',
    },
    {
      type: 'session.artifact',
      groupId: 'result',
      label: 'Audit summary',
      relativePath: 'marble-output/audit-positioning/summary.md',
      timestamp: '2026-06-22T12:00:03.000Z',
    },
    {
      type: 'session.complete',
      success: true,
      exitCode: 0,
      timestamp: '2026-06-22T12:00:04.000Z',
    },
  ])
  run.prompt = `Audit this positioning. ${imageDataUrl}`
  run.promptEdits = [
    {
      id: 'edit-1',
      label: `Visual input ${imageDataUrl}`,
      originalText: `Before ${imageDataUrl}`,
      value: `After ${imageDataUrl}`,
    },
  ]
  run.displayAttachments = [attachment]

  const compactedRun = compactTalkModeRunForPersistence(run)
  const compactedJson = JSON.stringify(compactedRun)

  assert.equal(compactedRun.events.length, 3)
  assert.doesNotMatch(compactedJson, /data:image\//)
  assert.deepEqual(compactedRun.displayAttachments, [attachment])
  assert.notEqual(compactedRun.displayAttachments, run.displayAttachments)
  assert.deepEqual(compactedRun.instructionSkills, run.instructionSkills)
  assert.notEqual(compactedRun.instructionSkills, run.instructionSkills)

  const assistantEvent = compactedRun.events.find(
    (event) =>
      event.type === 'agent.output' &&
      event.parsed?.params?.item?.type === 'agentMessage',
  )
  assert.ok(assistantEvent)
  assert.equal('raw' in assistantEvent, false)
  assert.equal(
    assistantEvent.parsed.params.item.text,
    'Created the audit summary.',
  )

  assert.ok(
    compactedRun.events.some(
      (event) =>
        event.type === 'session.artifact' &&
        event.relativePath === 'marble-output/audit-positioning/summary.md',
    ),
  )
  assert.ok(
    compactedRun.events.some(
      (event) => event.type === 'session.complete' && event.success === true,
    ),
  )
})

test('Talk mode persistence drops app-server streaming deltas', () => {
  for (const method of [
    'item/agentMessage/delta',
    'item/commandExecution/outputDelta',
    'item/fileChange/outputDelta',
    'item/fileChange/patchUpdated',
  ]) {
    const params =
      method === 'item/fileChange/patchUpdated'
        ? {
            threadId: 'thread-1',
            turnId: 'turn-1',
            itemId: 'item-1',
            changes: [],
          }
        : {
            threadId: 'thread-1',
            turnId: 'turn-1',
            itemId: 'item-1',
            delta: 'streaming text',
          }
    const compactedEvent = compactTalkModeStateEventForPersistence({
      type: 'agent.output',
      stream: 'stdout',
      parsed: {
        method,
        params,
      },
      timestamp: '2026-06-22T12:00:01.000Z',
    })

    assert.equal(compactedEvent, null)
  }

  const completedEvent = compactTalkModeStateEventForPersistence({
    type: 'agent.output',
    stream: 'stdout',
    parsed: {
      method: 'item/completed',
      params: {
        item: {
          id: 'assistant-message-1',
          type: 'agentMessage',
          text: 'Completed assistant text.',
        },
      },
    },
    timestamp: '2026-06-22T12:00:02.000Z',
  })

  assert.ok(completedEvent)
  assert.equal(completedEvent.parsed.params.item.text, 'Completed assistant text.')
})

test('Talk task card activity changes only for run state and artifacts', () => {
  const runningSignature = getTalkTaskCardActivitySignature('running', [])

  assert.equal(
    getTalkTaskCardActivitySignature('running', []),
    runningSignature,
  )
  assert.notEqual(
    getTalkTaskCardActivitySignature('running', ['marble-output/report.md']),
    runningSignature,
  )
  assert.notEqual(
    getTalkTaskCardActivitySignature('completed', []),
    runningSignature,
  )
  assert.notEqual(
    getTalkTaskCardActivitySignature('failed', []),
    runningSignature,
  )
})

test('Talk mode card persistence normalizes legacy attachments to display attachments', () => {
  const attachment = buildAttachment()
  const legacyCard = buildTaskCard({ attachments: [attachment] })
  legacyCard.prompt = `Audit this positioning. data:image/png;base64,${'b'.repeat(64)}`

  const normalizedLegacyCard = normalizeStoredTalkModeTaskCard(legacyCard)
  assert.doesNotMatch(JSON.stringify(normalizedLegacyCard), /data:image\//)
  assert.deepEqual(normalizedLegacyCard.displayAttachments, [attachment])
  assert.equal('attachments' in normalizedLegacyCard, false)

  const nextCard = buildTaskCard({
    toolIds: ['google', '__builtin_spreadsheet'],
    displayAttachments: [attachment],
  })
  const persistedCard = normalizeTalkModeTaskCardDisplayState(nextCard)
  assert.deepEqual(persistedCard.toolIds, ['google', '__builtin_spreadsheet'])
  assert.deepEqual(persistedCard.displayAttachments, [attachment])
  assert.equal('attachments' in persistedCard, false)
})
