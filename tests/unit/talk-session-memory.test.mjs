import assert from 'node:assert/strict'
import test from 'node:test'

import { buildTalkModeConversationContextSections } from '../../electron/talk-mode-conversation-context.mjs'
import { createTalkSessionMemoryContextState } from '../../src/components/talk-mode/session-memory.ts'

const timestamp = '2026-07-14T12:00:00.000Z'

test('current Talk turns stay out of background memory until the thread resets', () => {
  const initialContext = {
    talkTranscriptWorkspace: {
      text: '<transcript><user-response>older turn</user-response></transcript>',
      source: 'manual',
      updatedAt: timestamp,
    },
  }
  const currentTurnText = 'current-session-sentinel'
  const persistedContext = {
    talkTranscriptWorkspace: {
      text: [
        initialContext.talkTranscriptWorkspace.text,
        `<transcript><user-response>${currentTurnText}</user-response></transcript>`,
      ].join('\n\n'),
      source: 'manual',
      updatedAt: timestamp,
    },
  }
  const state = createTalkSessionMemoryContextState(initialContext)
  state.recordPersistedContext(persistedContext)

  const sections = buildTalkModeConversationContextSections({
    memoryContext: state.getReplyContext(),
    history: [{ role: 'user', text: currentTurnText }],
  }).join('\n\n')

  assert.equal(sections.match(new RegExp(currentTurnText, 'g'))?.length, 1)
  state.startNewThread()
  assert.match(
    state.getReplyContext().talkTranscriptWorkspace.text,
    new RegExp(currentTurnText),
  )
})
