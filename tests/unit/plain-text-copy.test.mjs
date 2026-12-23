import assert from 'node:assert/strict'
import test from 'node:test'

import { copySelectionAsPlainText } from '../../shared/plain-text-copy.js'

test('selected Marble text replaces the default rich copy with plain text', () => {
  const clipboardWrites = []
  let defaultPrevented = false
  const event = {
    clipboardData: {
      setData: (format, text) => clipboardWrites.push([format, text]),
    },
    preventDefault: () => {
      defaultPrevented = true
    },
  }

  const copied = copySelectionAsPlainText(event, 'Quick confirmation for tomorrow')

  assert.equal(copied, true)
  assert.equal(defaultPrevented, true)
  assert.deepEqual(clipboardWrites, [
    ['text/plain', 'Quick confirmation for tomorrow'],
  ])
})

test('an empty selection leaves normal copy behavior unchanged', () => {
  let defaultPrevented = false
  const event = {
    clipboardData: {
      setData: () => assert.fail('empty selections should not write clipboard data'),
    },
    preventDefault: () => {
      defaultPrevented = true
    },
  }

  const copied = copySelectionAsPlainText(event, '')

  assert.equal(copied, false)
  assert.equal(defaultPrevented, false)
})

test('missing clipboard data fails instead of copying styled HTML', () => {
  let defaultPrevented = false
  const event = {
    clipboardData: null,
    preventDefault: () => {
      defaultPrevented = true
    },
  }

  assert.throws(
    () => copySelectionAsPlainText(event, 'Selected assistant output'),
    /did not provide writable clipboard data/,
  )
  assert.equal(defaultPrevented, true)
})
