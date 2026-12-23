import assert from 'node:assert/strict'
import test from 'node:test'

import {
  doesTalkTaskCompletionNeedAttention,
  isTalkTaskChatActivelyFocused,
} from '../../src/lib/talk-mode-announcements.ts'

const baseState = {
  cardId: 'card-1',
  mainWindowFocused: true,
  openCardId: 'card-1',
  openFilePath: null,
  settingsPanelOpen: false,
}

test('Talk task chat is active when the same card is open and MarbleOS is focused', () => {
  assert.equal(isTalkTaskChatActivelyFocused(baseState), true)
})

test('Talk completion needs no attention when its task chat is actively focused', () => {
  assert.equal(doesTalkTaskCompletionNeedAttention(baseState), false)
})

test('Talk task chat is not active when the app is backgrounded', () => {
  assert.equal(
    isTalkTaskChatActivelyFocused({
      ...baseState,
      mainWindowFocused: false,
    }),
    false,
  )
})

test('Talk task chat is not active when another card is open', () => {
  assert.equal(
    isTalkTaskChatActivelyFocused({
      ...baseState,
      openCardId: 'card-2',
    }),
    false,
  )
})

test('Talk completion needs attention when another card is open', () => {
  assert.equal(
    doesTalkTaskCompletionNeedAttention({
      ...baseState,
      openCardId: 'card-2',
    }),
    true,
  )
})

test('Talk task chat is not active when settings cover the stage', () => {
  assert.equal(
    isTalkTaskChatActivelyFocused({
      ...baseState,
      settingsPanelOpen: true,
    }),
    false,
  )
})

test('Talk task chat is not active when a file is on the stage', () => {
  assert.equal(
    isTalkTaskChatActivelyFocused({
      ...baseState,
      openFilePath: 'marble-output/card-1/result.md',
    }),
    false,
  )
})
