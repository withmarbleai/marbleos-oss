import assert from 'node:assert/strict'
import test from 'node:test'

import { isWorkflowPromptDimensionControl } from '../../src/lib/workflow-prompt-document.ts'

test('platform controls are not treated as graphic dimension controls', () => {
  assert.equal(
    isWorkflowPromptDimensionControl({
      id: 'platform',
      type: 'single-select',
      label: 'platform',
      value: '',
      options: ['Instagram', 'LinkedIn', 'TikTok'],
      selected: ['Instagram'],
      addable: false,
    }),
    false,
  )
})

test('graphic dimension controls are detected by label and values', () => {
  assert.equal(
    isWorkflowPromptDimensionControl({
      id: 'dimensions',
      type: 'single-select',
      label: 'dimensions',
      value: '',
      options: ['Instagram Post (1080x1080)', 'Instagram Story (1080x1920)'],
      selected: ['Instagram Post (1080x1080)'],
      addable: false,
    }),
    true,
  )

  assert.equal(
    isWorkflowPromptDimensionControl({
      id: 'platform_size',
      type: 'single-select',
      label: 'platform size',
      value: '',
      options: ['Instagram Post (1080x1080)', 'Instagram Story (1080x1920)'],
      selected: ['Instagram Story (1080x1920)'],
      addable: false,
    }),
    true,
  )
})
