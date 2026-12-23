import assert from 'node:assert/strict'
import test from 'node:test'

import {
  getTalkBoardWidgetPositionAvoidingOverlap,
} from '../../src/components/talk-mode/widgets/board-widget-layout.ts'
import {
  clampTalkCustomFeedWidgetPosition,
  getTalkCustomFeedWidgetHeight,
  getNewTalkCustomFeedWidgetPosition,
} from '../../src/components/talk-mode/widgets/custom-feed-widget-layout.ts'

test('custom feed widget height follows minimized, collapsed, and expanded states', () => {
  assert.equal(getTalkCustomFeedWidgetHeight(3, true, false), 44)
  assert.equal(getTalkCustomFeedWidgetHeight(3, false, false), 196)
  assert.equal(getTalkCustomFeedWidgetHeight(3, false, true), 432)
})

test('custom feed widget expanded height caps its visible rows at three', () => {
  assert.equal(getTalkCustomFeedWidgetHeight(15, false, true), 432)
})

test('custom metrics widget reserves room for a compact metric group', () => {
  assert.equal(getTalkCustomFeedWidgetHeight(2, false, false, 'metrics'), 228)
  assert.equal(getTalkCustomFeedWidgetHeight(2, false, true, 'metrics'), 378)
})

test('custom calendar widget uses compact event rows', () => {
  assert.equal(getTalkCustomFeedWidgetHeight(2, false, false, 'calendar'), 166)
  assert.equal(getTalkCustomFeedWidgetHeight(2, false, true, 'calendar'), 254)
})

test('new custom feed widgets occupy successive board slots', () => {
  assert.deepEqual(getNewTalkCustomFeedWidgetPosition(0, 1200, 800), {
    x: 28,
    y: 118,
  })
  assert.deepEqual(getNewTalkCustomFeedWidgetPosition(1, 1200, 800), {
    x: 388,
    y: 118,
  })
  assert.deepEqual(getNewTalkCustomFeedWidgetPosition(3, 1200, 800), {
    x: 28,
    y: 338,
  })
})

test('custom feed widget positions stay inside the board', () => {
  assert.deepEqual(
    clampTalkCustomFeedWidgetPosition({ x: 900, y: 700 }, 800, 600, 432),
    { x: 432, y: 140 },
  )
})

test('talk files widget moves below expanded tools when there is room', () => {
  const position = getTalkBoardWidgetPositionAvoidingOverlap({
    boardHeight: 900,
    inset: 28,
    anchorPosition: { x: 780, y: 118 },
    anchorSize: { width: 192, height: 352 },
    movingPosition: { x: 764, y: 338 },
    movingSize: { width: 208, height: 190 },
  })

  assert.deepEqual(position, { x: 764, y: 486 })
})

test('talk files widget moves above tools when the bottom lane is full', () => {
  const position = getTalkBoardWidgetPositionAvoidingOverlap({
    boardHeight: 560,
    inset: 28,
    anchorPosition: { x: 780, y: 250 },
    anchorSize: { width: 192, height: 260 },
    movingPosition: { x: 764, y: 338 },
    movingSize: { width: 208, height: 180 },
  })

  assert.deepEqual(position, { x: 764, y: 54 })
})

test('talk board widget ignores an anchor in a different horizontal lane', () => {
  const position = getTalkBoardWidgetPositionAvoidingOverlap({
    boardHeight: 700,
    inset: 28,
    anchorPosition: { x: 40, y: 118 },
    anchorSize: { width: 192, height: 352 },
    movingPosition: { x: 764, y: 338 },
    movingSize: { width: 208, height: 190 },
  })

  assert.deepEqual(position, { x: 764, y: 338 })
})

test('talk board widget keeps a non-overlapping lower position', () => {
  const position = getTalkBoardWidgetPositionAvoidingOverlap({
    boardHeight: 900,
    inset: 28,
    anchorPosition: { x: 780, y: 118 },
    anchorSize: { width: 192, height: 190 },
    movingPosition: { x: 764, y: 520 },
    movingSize: { width: 208, height: 190 },
  })

  assert.deepEqual(position, { x: 764, y: 520 })
})

test('talk tools widget moves below expanded files when tools are underneath', () => {
  const position = getTalkBoardWidgetPositionAvoidingOverlap({
    boardHeight: 1000,
    inset: 28,
    anchorPosition: { x: 260, y: 338 },
    anchorSize: { width: 208, height: 300 },
    movingPosition: { x: 410, y: 506 },
    movingSize: { width: 192, height: 236 },
  })

  assert.deepEqual(position, { x: 410, y: 654 })
})

test('talk tools widget moves above expanded files when tools are above', () => {
  const position = getTalkBoardWidgetPositionAvoidingOverlap({
    boardHeight: 900,
    inset: 28,
    anchorPosition: { x: 386, y: 438 },
    anchorSize: { width: 208, height: 300 },
    movingPosition: { x: 536, y: 260 },
    movingSize: { width: 192, height: 260 },
  })

  assert.deepEqual(position, { x: 536, y: 162 })
})
