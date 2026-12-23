export const MAX_CONTEXT_MENU_SPELLING_SUGGESTIONS = 8

export function parseContextMenuSpellingSuggestions(value) {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .filter((suggestion) => typeof suggestion === 'string' && suggestion.trim())
    .slice(0, MAX_CONTEXT_MENU_SPELLING_SUGGESTIONS)
}

export function buildTextContextMenuTemplate({
  params,
  spellingSuggestions = [],
  replaceMisspelling,
  addWordToDictionary,
  copyText,
}) {
  if (!params || typeof params !== 'object') {
    return []
  }

  if (!params.isEditable) {
    return buildReadOnlySelectionMenuTemplate(params, copyText)
  }

  const editFlags = params.editFlags ?? {}
  const canPaste = Boolean(editFlags.canPaste)
  const spellingTemplate = [
    ...spellingSuggestions.map((suggestion) => ({
      label: suggestion,
      click: () => replaceMisspelling(suggestion),
    })),
    ...(spellingSuggestions.length > 0 ? [{ type: 'separator' }] : []),
    ...(params.misspelledWord
      ? [
          {
            label: 'Add to dictionary',
            click: () => addWordToDictionary(params.misspelledWord),
          },
          { type: 'separator' },
        ]
      : []),
  ]
  const editTemplate = [
    { role: 'undo', enabled: Boolean(editFlags.canUndo) },
    { role: 'redo', enabled: Boolean(editFlags.canRedo) },
    { type: 'separator' },
    { role: 'cut', enabled: Boolean(editFlags.canCut) },
    { role: 'copy', enabled: Boolean(editFlags.canCopy) },
    { role: 'paste', enabled: canPaste },
    { role: 'delete', enabled: Boolean(editFlags.canDelete) },
    { type: 'separator' },
    { role: 'selectAll', enabled: Boolean(editFlags.canSelectAll) },
  ]

  if (editFlags.canEditRichly) {
    editTemplate.splice(6, 0, { role: 'pasteAndMatchStyle', enabled: canPaste })
  }

  return [...spellingTemplate, ...editTemplate]
}

function buildReadOnlySelectionMenuTemplate(params, copyText) {
  if (typeof params.selectionText !== 'string' || params.selectionText.length === 0) {
    return []
  }

  const editFlags = params.editFlags ?? {}
  const menuTemplate = [
    {
      label: 'Copy',
      enabled: true,
      click: () => copyText(params.selectionText),
    },
  ]

  if (editFlags.canSelectAll) {
    menuTemplate.push({ type: 'separator' }, { role: 'selectAll', enabled: true })
  }

  return menuTemplate
}
