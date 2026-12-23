import assert from 'node:assert/strict'
import test from 'node:test'

import {
  WORKFLOW_INPUT_TEXTAREA_MAX_HEIGHT_PX,
  WORKFLOW_INPUT_TEXTAREA_MIN_HEIGHT_PX,
  getWorkflowInputTextareaHeight,
} from '../../src/components/workflow-input-composer-layout.ts'

test('workflow guidance composer keeps empty input compact', () => {
  assert.equal(
    getWorkflowInputTextareaHeight({
      value: '',
      scrollHeight: WORKFLOW_INPUT_TEXTAREA_MAX_HEIGHT_PX,
    }),
    WORKFLOW_INPUT_TEXTAREA_MIN_HEIGHT_PX,
  )
})

test('workflow guidance composer caps long input height', () => {
  assert.equal(
    getWorkflowInputTextareaHeight({
      value: 'Compare launch posts across social platforms.',
      scrollHeight: 500,
    }),
    WORKFLOW_INPUT_TEXTAREA_MAX_HEIGHT_PX,
  )
})
