import assert from 'node:assert/strict'
import test from 'node:test'

import {
  TALK_COMPOSER_TEXTAREA_MAX_HEIGHT_PX,
  TALK_COMPOSER_TEXTAREA_MIN_HEIGHT_PX,
  getTalkComposerTextareaHeight,
  hasTalkComposerMultipleVisualRows,
} from '../../src/components/talk-mode/composer-layout.ts'

test('talk composer keeps empty input compact despite stale scroll height', () => {
  assert.equal(
    getTalkComposerTextareaHeight({
      value: '',
      scrollHeight: TALK_COMPOSER_TEXTAREA_MAX_HEIGHT_PX,
    }),
    TALK_COMPOSER_TEXTAREA_MIN_HEIGHT_PX,
  )
  assert.equal(hasTalkComposerMultipleVisualRows(TALK_COMPOSER_TEXTAREA_MIN_HEIGHT_PX), false)
})

test('talk composer caps non-empty input at the max height', () => {
  assert.equal(
    getTalkComposerTextareaHeight({
      value: 'Compare launch posts across social platforms.',
      scrollHeight: 500,
    }),
    TALK_COMPOSER_TEXTAREA_MAX_HEIGHT_PX,
  )
  assert.equal(hasTalkComposerMultipleVisualRows(TALK_COMPOSER_TEXTAREA_MAX_HEIGHT_PX), true)
})
