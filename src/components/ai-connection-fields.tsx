import { ChevronDown } from 'lucide-react'
import type { AiProviderId } from '../lib/ai-connection-draft'
import {
  CLAUDE_MODEL_OPTIONS,
  getClaudeModelSelectValue,
  isPresetClaudeModel,
  OTHER_CLAUDE_MODEL_OPTION,
} from '../lib/claude-models'
import { ApiKeyInput } from './api-key-input'

export type AiConnectionFieldsProps = {
  selectedAiProvider: AiProviderId
  openAiApiKeyInput: string
  claudeApiKeyInput: string
  claudeModelInput: string
  onSetOpenAiApiKeyInput: (value: string) => void
  onSetClaudeApiKeyInput: (value: string) => void
  onSetClaudeModelInput: (value: string) => void
  providerKeys: BootstrapPayload['providerKeys']
}

export function AiConnectionFields({
  selectedAiProvider,
  openAiApiKeyInput,
  claudeApiKeyInput,
  claudeModelInput,
  onSetOpenAiApiKeyInput,
  onSetClaudeApiKeyInput,
  onSetClaudeModelInput,
  providerKeys,
}: AiConnectionFieldsProps) {
  if (selectedAiProvider === 'marble') return null

  const openAi = selectedAiProvider === 'openai'
  const inputLabel = openAi ? 'OpenAI API key' : 'Claude API key'
  return (
    <div className="mt-4 space-y-4">
      <div>
        <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-[#748492]">
          {inputLabel}
        </label>
        <ApiKeyInput
          key={selectedAiProvider}
          value={openAi ? openAiApiKeyInput : claudeApiKeyInput}
          onChange={openAi ? onSetOpenAiApiKeyInput : onSetClaudeApiKeyInput}
          placeholder={
            providerKeys[selectedAiProvider]
              ? 'Leave blank to use saved key'
              : openAi ? 'sk-...' : 'sk-ant-...'
          }
          inputLabel={inputLabel}
          className=""
        />
      </div>
      {selectedAiProvider === 'claude' ? (
        <>
          <div>
            <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-[#748492]">
              Claude model
            </label>
            <div className="relative">
              <select
                aria-label="Claude model"
                value={getClaudeModelSelectValue(claudeModelInput)}
                onChange={(event) => {
                  const nextValue = event.target.value
                  if (nextValue === OTHER_CLAUDE_MODEL_OPTION) {
                    onSetClaudeModelInput(
                      isPresetClaudeModel(claudeModelInput) ? '' : claudeModelInput,
                    )
                    return
                  }

                  onSetClaudeModelInput(nextValue)
                }}
                className="w-full appearance-none rounded-xl border border-white/8 bg-black/20 px-3 py-2.5 pr-10 text-sm text-[#e4e8ed] placeholder:text-[#5a6575] focus:outline-none focus:ring-1 focus:ring-[color:var(--talk-accent-ring)]"
              >
                {CLAUDE_MODEL_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
                <option value={OTHER_CLAUDE_MODEL_OPTION}>Other Claude model</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#7e909f]" />
            </div>
          </div>

          {getClaudeModelSelectValue(claudeModelInput) === OTHER_CLAUDE_MODEL_OPTION ? (
            <div>
              <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-[#748492]">
                Claude model ID
              </label>
              <input
                type="text"
                value={claudeModelInput}
                onChange={(event) => onSetClaudeModelInput(event.target.value)}
                aria-label="Claude model ID"
                placeholder="Enter a Claude model ID"
                className="w-full rounded-xl border border-white/8 bg-black/20 px-3 py-3 text-sm text-[#e4e8ed] placeholder:text-[#5a6575] focus:outline-none focus:ring-1 focus:ring-[color:var(--talk-accent-ring)]"
              />
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
