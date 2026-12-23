import assert from 'node:assert/strict'
import test from 'node:test'

import {
  advanceTalkBoardSwipe,
  createTalkBoardSwipeState,
} from '../../src/components/talk-mode/board-swipe.ts'

const COMMIT_DISTANCE = 96

function advance(state, horizontalDelta) {
  return advanceTalkBoardSwipe(state, horizontalDelta, COMMIT_DISTANCE)
}

test('Talk board swipe commits once in the original direction', () => {
  const first = advance(createTalkBoardSwipeState(), 60)
  assert.equal(first.direction, null)

  const committed = advance(first.state, 40)
  assert.equal(committed.direction, 1)

  const momentum = advance(committed.state, 120)
  assert.equal(momentum.direction, null)
})

test('Talk board swipe commits an immediate deliberate reverse swipe', () => {
  const committed = advance(createTalkBoardSwipeState(), 100)
  assert.equal(committed.direction, 1)

  const reverseStart = advance(committed.state, -50)
  assert.equal(reverseStart.direction, null)

  const reversed = advance(reverseStart.state, -50)
  assert.equal(reversed.direction, -1)
})

test('Talk board swipe ignores small reverse momentum and bounce', () => {
  const committed = advance(createTalkBoardSwipeState(), 100)
  const bounce = advance(committed.state, -30)
  assert.equal(bounce.direction, null)

  const resumedMomentum = advance(bounce.state, 10)
  assert.equal(resumedMomentum.direction, null)
  assert.equal(resumedMomentum.state.reverseAccumulatedX, 0)
})
