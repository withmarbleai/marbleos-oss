import assert from 'node:assert/strict'
import test from 'node:test'

import {
  getDisplayedTalkToolWidgetExpanded,
  getTalkToolShortcutIndex,
  getTalkToolShortcutLabel,
  isTalkToolShortcutModifierActive,
  TALK_TOOL_SHORTCUT_COUNT,
} from '../../src/components/talk-mode/widgets/tools-widget-shortcuts.ts'

test('tool shortcuts require Command without another modifier', () => {
  assert.equal(
    isTalkToolShortcutModifierActive({
      metaKey: true,
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
    }),
    true,
  )

  for (const modifier of ['ctrlKey', 'altKey', 'shiftKey']) {
    assert.equal(
      isTalkToolShortcutModifierActive({
        metaKey: true,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        [modifier]: true,
      }),
      false,
      modifier,
    )
  }
})

test('top-row number keys map to the first nine pinned tools', () => {
  assert.equal(TALK_TOOL_SHORTCUT_COUNT, 9)

  for (let index = 0; index < TALK_TOOL_SHORTCUT_COUNT; index += 1) {
    assert.equal(getTalkToolShortcutIndex(`Digit${index + 1}`), index)
    assert.equal(getTalkToolShortcutLabel(index), String(index + 1))
  }
})

test('unassigned keys and tool positions do not receive shortcuts', () => {
  assert.equal(getTalkToolShortcutIndex('Digit0'), null)
  assert.equal(getTalkToolShortcutIndex('Numpad1'), null)
  assert.equal(getTalkToolShortcutIndex('KeyA'), null)
  assert.equal(getTalkToolShortcutLabel(-1), null)
  assert.equal(getTalkToolShortcutLabel(9), null)
})

test('shortcut hints temporarily expand only a collapsible widget', () => {
  assert.equal(
    getDisplayedTalkToolWidgetExpanded({
      toolCount: 6,
      manuallyExpanded: false,
      shortcutHintsVisible: true,
    }),
    false,
  )
  assert.equal(
    getDisplayedTalkToolWidgetExpanded({
      toolCount: 7,
      manuallyExpanded: false,
      shortcutHintsVisible: true,
    }),
    true,
  )
})

test('manual expansion survives shortcut hint dismissal', () => {
  assert.equal(
    getDisplayedTalkToolWidgetExpanded({
      toolCount: 7,
      manuallyExpanded: true,
      shortcutHintsVisible: false,
    }),
    true,
  )
  assert.equal(
    getDisplayedTalkToolWidgetExpanded({
      toolCount: 7,
      manuallyExpanded: false,
      shortcutHintsVisible: false,
    }),
    false,
  )
})
