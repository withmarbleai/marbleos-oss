import { useState } from 'react'

type ChatGptModelToggleProps = {
  value: ChatGptModel | null
  models: BootstrapPayload['chatGptModels']
  onRefresh: () => Promise<void>
  disabled?: boolean
  onChange: (model: ChatGptModel) => Promise<void>
}

export function ChatGptModelToggle({
  value,
  models,
  onRefresh,
  disabled = false,
  onChange,
}: ChatGptModelToggleProps) {
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  async function updateModel(model?: ChatGptModel) {
    if (model === value || saving) {
      return
    }

    setSaveError('')
    setSaving(true)
    try {
      if (model) await onChange(model)
      else await onRefresh()
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : 'Unable to update the ChatGPT model.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <fieldset disabled={disabled || saving}>
      <legend className="text-sm font-medium text-[#e4e8ed]">
        ChatGPT model
      </legend>
      <p className="mt-0.5 text-xs leading-5 text-[#8796a3]">
        Choose which model Marble uses with your ChatGPT subscription.{' '}
        <a
          href="https://chatgpt.com/settings/usage"
          target="_blank"
          rel="noreferrer"
          className="text-[#9ec9e3] hover:underline"
        >
          View ChatGPT usage
        </a>
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup">
        {models.choices.map(({ slug, displayName }) => {
          const selected = slug === value

          return (
            <button
              key={slug}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={displayName}
              onClick={() => void updateModel(slug)}
              className={`rounded-xl border px-3 py-3 text-left transition disabled:opacity-55 ${
                selected
                  ? 'border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-soft)]'
                  : 'border-white/8 bg-black/15 hover:border-white/14 hover:bg-white/[0.055]'
              }`}
            >
              <span className="block text-sm font-medium text-[#e7edf2]">
                {displayName}
              </span>
              <span className="mt-1 block text-[11px] leading-4 text-[#8796a3]">
                {slug}
              </span>
            </button>
          )
        })}
      </div>
      <button
        type="button"
        onClick={() => void updateModel()}
        className="mt-2 text-xs text-[#9ec9e3] hover:underline disabled:opacity-55"
      >
        Refresh models
      </button>
      {models.error ? (
        <p role="alert" className="mt-2 text-xs leading-5 text-red-300">{models.error}</p>
      ) : null}
      {saveError ? (
        <p className="mt-2 text-xs leading-5 text-red-300">{saveError}</p>
      ) : null}
    </fieldset>
  )
}
