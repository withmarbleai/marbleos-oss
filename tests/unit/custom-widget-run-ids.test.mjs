import assert from 'node:assert/strict'
import test from 'node:test'

import {
  beginCustomWidgetRun,
  cancelCustomWidgetRun,
  finishCustomWidgetRun,
  isCurrentCustomWidgetRun,
} from '../../src/components/talk-mode/widgets/custom-widget-run-ids.ts'

test('a newer widget run replaces the previous run ID', () => {
  const activeRunIds = new Map()

  assert.equal(beginCustomWidgetRun(activeRunIds, 'widget-1', 'run-1'), null)
  assert.equal(
    beginCustomWidgetRun(activeRunIds, 'widget-1', 'run-2'),
    'run-1',
  )
  assert.equal(isCurrentCustomWidgetRun(activeRunIds, 'widget-1', 'run-1'), false)
  assert.equal(isCurrentCustomWidgetRun(activeRunIds, 'widget-1', 'run-2'), true)
})

test('an older completion cannot clear or replace the current widget run', () => {
  const activeRunIds = new Map([['widget-1', 'run-2']])

  assert.equal(finishCustomWidgetRun(activeRunIds, 'widget-1', 'run-1'), false)
  assert.equal(activeRunIds.get('widget-1'), 'run-2')
  assert.equal(finishCustomWidgetRun(activeRunIds, 'widget-1', 'run-2'), true)
  assert.equal(activeRunIds.has('widget-1'), false)
})

test('cancelling returns and removes only the active widget run', () => {
  const activeRunIds = new Map([['widget-1', 'run-1']])

  assert.equal(cancelCustomWidgetRun(activeRunIds, 'widget-1'), 'run-1')
  assert.equal(cancelCustomWidgetRun(activeRunIds, 'widget-1'), null)
})
