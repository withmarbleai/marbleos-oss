export const CLAUDE_MODEL_OPTIONS = [
  {
    value: 'claude-sonnet-4-6',
    label: 'Claude Sonnet 4.6',
  },
  {
    value: 'claude-opus-4-6',
    label: 'Claude Opus 4.6',
  },
] as const

export const DEFAULT_CLAUDE_PROXY_MODEL = CLAUDE_MODEL_OPTIONS[0].value
export const OTHER_CLAUDE_MODEL_OPTION = '__other_claude_model__'

export function isPresetClaudeModel(model: string | null | undefined) {
  const trimmed = model?.trim() ?? ''
  return CLAUDE_MODEL_OPTIONS.some((option) => option.value === trimmed)
}

export function getClaudeModelSelectValue(model: string | null | undefined) {
  const trimmed = model?.trim() ?? ''
  return isPresetClaudeModel(trimmed) ? trimmed : OTHER_CLAUDE_MODEL_OPTION
}
