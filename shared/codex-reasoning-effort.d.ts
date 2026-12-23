export const CODEX_REASONING_EFFORTS: readonly ['low', 'medium', 'high', 'xhigh']

export type CodexReasoningEffort = (typeof CODEX_REASONING_EFFORTS)[number]

export const DEFAULT_CODEX_REASONING_EFFORT: CodexReasoningEffort

export function normalizeCodexReasoningEffort(value: unknown): CodexReasoningEffort
