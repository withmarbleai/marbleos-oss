import assert from 'node:assert/strict'
import test from 'node:test'

import {
  getRunArrayUpdatesForEvent,
  LiveAgentItemsStore,
} from '../../src/lib/live-agent-items-store.ts'

function buildAssistantDelta(index) {
  return {
    type: 'agent.output',
    stream: 'stdout',
    parsed: {
      method: 'item/agentMessage/delta',
      params: {
        itemId: 'assistant-1',
        delta: `chunk-${index} `,
      },
    },
    timestamp: '2026-07-15T12:00:00.000Z',
  }
}

test('closed Talk cards turn an 88-delta burst into zero run-array updates', () => {
  const scheduledFrames = []
  const store = new LiveAgentItemsStore((callback) => {
    scheduledFrames.push(callback)
  })
  const deltas = Array.from({ length: 88 }, (_, index) => buildAssistantDelta(index))
  const beforeRunArrayUpdateCount = deltas.length * 2
  let afterRunArrayUpdateCount = 0

  for (const event of deltas) {
    const updates = getRunArrayUpdatesForEvent(event, true)
    afterRunArrayUpdateCount +=
      Number(updates.updateRuns) + Number(updates.updateTalkRuns)
    store.applyEvent('run-1', event)
  }

  assert.equal(beforeRunArrayUpdateCount, 176)
  assert.equal(afterRunArrayUpdateCount, 0)
  assert.equal(scheduledFrames.length, 0)
  assert.equal(
    store.getSnapshot('run-1')?.assistantMessage?.message,
    deltas.map((event) => event.parsed.params.delta).join(''),
  )
})

test('open Talk chat publishes one renderer update for a burst in one frame', () => {
  const scheduledFrames = []
  const store = new LiveAgentItemsStore((callback) => {
    scheduledFrames.push(callback)
  })
  let notificationCount = 0
  const unsubscribe = store.subscribe('run-1', () => {
    notificationCount += 1
  })

  for (let index = 0; index < 88; index += 1) {
    store.applyEvent('run-1', buildAssistantDelta(index))
  }

  assert.equal(scheduledFrames.length, 1)
  assert.equal(notificationCount, 0)
  scheduledFrames[0]()
  assert.equal(notificationCount, 1)
  assert.equal(
    store.getSnapshot('run-1')?.assistantMessage?.message,
    Array.from({ length: 88 }, (_, index) => `chunk-${index} `).join(''),
  )
  unsubscribe()
})

test('Classic keeps its current per-delta run updates while Talk history stays still', () => {
  assert.deepEqual(
    getRunArrayUpdatesForEvent(buildAssistantDelta(0), false),
    { updateRuns: true, updateTalkRuns: false },
  )
})

test('completed assistant messages clear transient text and update both run arrays', () => {
  const store = new LiveAgentItemsStore(() => undefined)
  store.applyEvent('run-1', buildAssistantDelta(0))
  const completedEvent = {
    type: 'agent.output',
    stream: 'stdout',
    parsed: {
      method: 'item/completed',
      params: {
        item: {
          id: 'assistant-1',
          type: 'agentMessage',
          text: 'Final answer',
        },
      },
    },
    timestamp: '2026-07-15T12:00:01.000Z',
  }

  store.applyEvent('run-1', completedEvent)

  assert.equal(store.getSnapshot('run-1'), null)
  assert.deepEqual(
    getRunArrayUpdatesForEvent(completedEvent, true),
    { updateRuns: true, updateTalkRuns: true },
  )
})

test('run-state completion preserves matching streamed result-output markup', () => {
  const store = new LiveAgentItemsStore(() => undefined)
  store.applyEvent('run-1', {
    ...buildAssistantDelta(0),
    parsed: {
      method: 'item/agentMessage/delta',
      params: {
        itemId: 'assistant-1',
        delta: '<result_output>Final answer</result_output>',
      },
    },
  })
  const completedEvent = {
    type: 'agent.output',
    stream: 'stdout',
    parsed: {
      method: 'item/completed',
      params: {
        item: {
          id: 'assistant-1',
          type: 'agentMessage',
          text: 'Final answer',
        },
      },
    },
    timestamp: '2026-07-15T12:00:01.000Z',
  }

  const runStateEvent = store.getEventForRunState('run-1', completedEvent)
  store.applyEvent('run-1', completedEvent)

  assert.equal(
    runStateEvent.parsed.params.item.text,
    '<result_output>Final answer</result_output>',
  )
  assert.equal(completedEvent.parsed.params.item.text, 'Final answer')
  assert.equal(store.getSnapshot('run-1'), null)
})
