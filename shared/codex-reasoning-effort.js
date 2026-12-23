export const CODEX_REASONING_EFFORTS = ['low', 'medium', 'high', 'xhigh']

export const DEFAULT_CODEX_REASONING_EFFORT = 'medium'

export function normalizeCodexReasoningEffort(value) {
  return CODEX_REASONING_EFFORTS.includes(value)
    ? value
    : DEFAULT_CODEX_REASONING_EFFORT
}
