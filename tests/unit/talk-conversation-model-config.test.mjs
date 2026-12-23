import assert from 'node:assert/strict'
import test from 'node:test'

import {
  TALK_CONVERSATION_THINKING_CONFIG,
  TALK_REPLY_THINKING_CONFIG,
} from '../../electron/talk-conversation-model-config.mjs'

test('Talk replies request low thinking', () => {
  assert.deepEqual(TALK_REPLY_THINKING_CONFIG, { thinkingLevel: 'LOW' })
})

test('Hallway conversations request low thinking', () => {
  assert.deepEqual(TALK_CONVERSATION_THINKING_CONFIG, { thinkingLevel: 'LOW' })
})
