export function copySelectionAsPlainText(event, selectionText) {
  if (typeof selectionText !== 'string' || selectionText.length === 0) {
    return false
  }

  event.preventDefault()
  if (!event.clipboardData || typeof event.clipboardData.setData !== 'function') {
    throw new Error('The copy event did not provide writable clipboard data.')
  }

  event.clipboardData.setData('text/plain', selectionText)
  return true
}
