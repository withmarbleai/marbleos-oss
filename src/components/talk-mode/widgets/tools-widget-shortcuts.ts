import { TALK_TOOL_WIDGET_COLLAPSED_COUNT } from './tools-widget-layout.ts'

const TALK_TOOL_SHORTCUT_CODES = [
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Digit6',
  'Digit7',
  'Digit8',
  'Digit9',
] as const

export const TALK_TOOL_SHORTCUT_COUNT = TALK_TOOL_SHORTCUT_CODES.length

export function isTalkToolShortcutModifierActive({
  metaKey,
  ctrlKey,
  altKey,
  shiftKey,
}: Pick<KeyboardEvent, 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>) {
  return metaKey && !ctrlKey && !altKey && !shiftKey
}

export function getTalkToolShortcutIndex(code: string) {
  const index = TALK_TOOL_SHORTCUT_CODES.indexOf(
    code as (typeof TALK_TOOL_SHORTCUT_CODES)[number],
  )
  return index >= 0 ? index : null
}

export function getTalkToolShortcutLabel(index: number) {
  return index >= 0 && index < TALK_TOOL_SHORTCUT_COUNT
    ? String(index + 1)
    : null
}

export function getDisplayedTalkToolWidgetExpanded({
  toolCount,
  manuallyExpanded,
  shortcutHintsVisible,
}: {
  toolCount: number
  manuallyExpanded: boolean
  shortcutHintsVisible: boolean
}) {
  return (
    manuallyExpanded ||
    (shortcutHintsVisible && toolCount > TALK_TOOL_WIDGET_COLLAPSED_COUNT)
  )
}
