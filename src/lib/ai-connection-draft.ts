import { DEFAULT_CLAUDE_PROXY_MODEL } from './claude-models.ts'

export type AiProviderId = NonNullable<AiConnectionSummary['providerId']>

export type AiConnectionDraft = {
  providerId: AiProviderId
  openAiApiKey: string
  claudeApiKey: string
  claudeModel: string
}

export function buildSavedAiConnectionDraft(
  aiConnection: Pick<AiConnectionSummary, 'providerId' | 'proxyModel'> | null | undefined,
): AiConnectionDraft {
  return {
    providerId: aiConnection?.providerId ?? 'marble',
    openAiApiKey: '',
    claudeApiKey: '',
    claudeModel: aiConnection?.providerId === 'claude' && aiConnection.proxyModel
      ? aiConnection.proxyModel
      : DEFAULT_CLAUDE_PROXY_MODEL,
  }
}

export const AI_PROVIDER_OPTIONS: Array<{
  id: AiProviderId
  label: string
  description: string
}> = [
  {
    id: 'marble',
    label: 'ChatGPT account',
    description: 'Use your ChatGPT subscription through Marble.',
  },
  {
    id: 'openai',
    label: 'OpenAI key',
    description: 'Use your own OpenAI API key.',
  },
  {
    id: 'claude',
    label: 'Claude key',
    description: 'Use your own Anthropic API key.',
  },
]
