import assert from 'node:assert/strict'
import test from 'node:test'

import {
  TALK_TASK_COMPOSER_MAX_WIDTH_PX,
  TALK_TASK_STAGE_DOCKED_BOTTOM_OFFSET_PX,
  TALK_TASK_STAGE_MIN_BOTTOM_OFFSET_PX,
  getTalkTaskComposerMaxWidth,
  getTalkTaskStageBottomOffset,
  getTalkTaskStageDockedComposerHeight,
} from '../../src/components/talk-mode/task-stage-layout.ts'

test('task composer stays inside a narrow task panel', () => {
  assert.equal(getTalkTaskComposerMaxWidth(560), 520)
  assert.equal(getTalkTaskComposerMaxWidth(680), TALK_TASK_COMPOSER_MAX_WIDTH_PX)
  assert.equal(getTalkTaskComposerMaxWidth(900), TALK_TASK_COMPOSER_MAX_WIDTH_PX)
})

test('talk stage keeps its minimum bottom reserve for a compact composer', () => {
  assert.equal(
    getTalkTaskStageBottomOffset({
      composerBottomOffsetPx: 48,
      composerStackHeightPx: 64,
      composerGapPx: 16,
    }),
    TALK_TASK_STAGE_MIN_BOTTOM_OFFSET_PX,
  )
})

test('talk stage bottom reserve grows with the measured composer stack', () => {
  assert.equal(
    getTalkTaskStageBottomOffset({
      composerBottomOffsetPx: 48,
      composerStackHeightPx: 220,
      composerGapPx: 16,
    }),
    284,
  )
})

test('open task stage reserves its docked composer footer', () => {
  assert.equal(TALK_TASK_STAGE_DOCKED_BOTTOM_OFFSET_PX, 24)
  assert.equal(
    getTalkTaskStageDockedComposerHeight({
      composerBottomOffsetPx: 48,
      composerStackHeightPx: 64,
    }),
    104,
  )
})
