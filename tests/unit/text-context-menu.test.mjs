import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildTextContextMenuTemplate,
  parseContextMenuSpellingSuggestions,
} from '../../electron/text-context-menu.mjs'

test('read-only selected text gets a copy context menu', () => {
  const copiedText = []
  const template = buildTextContextMenuTemplate({
    params: {
      isEditable: false,
      selectionText: 'Selected assistant output',
      editFlags: { canCopy: false, canSelectAll: true },
    },
    copyText: (text) => copiedText.push(text),
  })

  assert.equal(template[0].label, 'Copy')
  assert.equal(template[0].enabled, true)
  template[0].click()
  assert.deepEqual(copiedText, ['Selected assistant output'])
  assert.deepEqual(template.slice(1), [
    { type: 'separator' },
    { role: 'selectAll', enabled: true },
  ])
})

test('read-only content without selected text has no context menu', () => {
  const template = buildTextContextMenuTemplate({
    params: {
      isEditable: false,
      selectionText: '',
      editFlags: { canSelectAll: true },
    },
  })

  assert.deepEqual(template, [])
})

test('editable text keeps edit actions and spelling items', () => {
  const calls = []
  const template = buildTextContextMenuTemplate({
    params: {
      isEditable: true,
      misspelledWord: 'teh',
      editFlags: {
        canUndo: true,
        canRedo: false,
        canCut: true,
        canCopy: true,
        canPaste: true,
        canDelete: true,
        canSelectAll: true,
        canEditRichly: true,
      },
    },
    spellingSuggestions: ['the'],
    replaceMisspelling: (suggestion) => calls.push(['replace', suggestion]),
    addWordToDictionary: (word) => calls.push(['dictionary', word]),
  })

  assert.equal(template[0].label, 'the')
  template[0].click()
  assert.equal(template[2].label, 'Add to dictionary')
  template[2].click()
  assert.deepEqual(calls, [
    ['replace', 'the'],
    ['dictionary', 'teh'],
  ])
  assert.deepEqual(
    template.map((item) => item.role ?? item.type ?? item.label),
    [
      'the',
      'separator',
      'Add to dictionary',
      'separator',
      'undo',
      'redo',
      'separator',
      'cut',
      'copy',
      'paste',
      'pasteAndMatchStyle',
      'delete',
      'separator',
      'selectAll',
    ],
  )
})

test('spelling suggestions ignore non-strings and stop at the menu limit', () => {
  const suggestions = parseContextMenuSpellingSuggestions([
    'one',
    '',
    2,
    'two',
    'three',
    'four',
    'five',
    'six',
    'seven',
    'eight',
    'nine',
  ])

  assert.deepEqual(suggestions, [
    'one',
    'two',
    'three',
    'four',
    'five',
    'six',
    'seven',
    'eight',
  ])
})
