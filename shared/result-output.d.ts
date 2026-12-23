export const RESULT_OUTPUT_OPEN_TAG: '<result_output>'
export const RESULT_OUTPUT_CLOSE_TAG: '</result_output>'

export type ResultOutputChunk = {
  kind: 'text' | 'result_output'
  text: string
}

export function splitResultOutputChunks(message: unknown): ResultOutputChunk[]

export function getResultOutputTexts(message: unknown): string[]

export function hasCompleteResultOutput(message: unknown): boolean

export function stripResultOutputMarkup(message: unknown): string

export function markdownToVisibleText(message: unknown): string

export function normalizeAssistantMarkdown(message: unknown): string

export function chooseCompletedAssistantMessageText(
  streamedMessage: unknown,
  completedMessage: unknown,
): string

export function buildVisibleTextFromAssistantMessages(
  messages: Array<{ message?: unknown; running?: boolean }>,
): string

export function buildClipboardTextFromAssistantMessages(
  messages: Array<{ message?: unknown; running?: boolean }>,
): string
