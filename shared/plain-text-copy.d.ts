export type PlainTextCopyEvent = {
  clipboardData: {
    setData(format: string, text: string): void
  } | null
  preventDefault(): void
}

export function copySelectionAsPlainText(
  event: PlainTextCopyEvent,
  selectionText: unknown,
): boolean
