import { useState } from 'react'
import { ApiKeyInput } from './api-key-input'

export type ProviderKeySettingsProps = {
  providerKeys: BootstrapPayload['providerKeys']
  onSetProviderKey: (input: Parameters<typeof window.marble.setProviderKey>[0]) => Promise<void>
}

type Provider = keyof BootstrapPayload['providerKeys']

const PROVIDERS: Array<{ id: Provider; label: string; description: string }> = [
  { id: 'apify', label: 'Apify', description: 'Run Apify Actors for web research.' },
  { id: 'composio', label: 'Composio', description: 'Connect apps through your Composio project.' },
  {
    id: 'openai',
    label: 'OpenAI',
    description: 'This key powers image generation and editing. If OpenAI is selected, adding or restoring this key also enables chat and automatic suggestions.',
  },
  { id: 'claude', label: 'Claude', description: 'Use Claude as your AI connection.' },
]

export function ProviderKeySettings({ providerKeys, onSetProviderKey }: ProviderKeySettingsProps) {
  const [editing, setEditing] = useState<Provider | null>(null)
  const [apiKey, setApiKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function edit(provider: Provider | null) {
    setEditing(provider)
    setApiKey('')
    setError('')
  }

  async function saveKey(provider: Provider, value: string) {
    setBusy(true)
    setError('')
    try {
      await onSetProviderKey({ provider, apiKey: value })
      edit(null)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to update the API key.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-[14px] border border-white/8 bg-[rgba(18,22,28,0.62)] px-4 py-3.5">
      <h3 className="text-sm font-medium text-[#e4e8ed]">API keys</h3>
      <p className="mt-1 text-xs leading-5 text-[#9faeb9]">
        Keys are encrypted on this device. Adding a key keeps your selected AI provider.
        Your provider may charge for use.
      </p>
      {PROVIDERS.map(({ id, label, description }) => (
        <div key={id} className="mt-3 border-t border-white/8 pt-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-[#e4e8ed]">
                {label}
                {providerKeys[id] ? (
                  <span className="ml-2 text-xs text-[#9dbf9d]">Saved</span>
                ) : null}
              </p>
              <p className="mt-0.5 text-xs leading-5 text-[#8796a3]">{description}</p>
            </div>
            <button
              type="button"
              disabled={busy}
              aria-expanded={editing === id}
              aria-label={`${editing === id ? 'Cancel editing' : providerKeys[id] ? 'Manage' : 'Add'} ${label} API key`}
              onClick={() => edit(editing === id ? null : id)}
              className="shrink-0 rounded-full border border-white/10 px-3 py-1.5 text-xs font-medium text-[#bdcbd6] hover:bg-white/8 disabled:opacity-45"
            >
              {editing === id ? 'Cancel' : providerKeys[id] ? 'Manage' : 'Add'}
            </button>
          </div>
          {editing === id ? (
            <form
              onSubmit={(event) => {
                event.preventDefault()
                if (apiKey.trim() && !busy) void saveKey(id, apiKey.trim())
              }}
            >
              <fieldset disabled={busy}>
                <ApiKeyInput
                  value={apiKey}
                  onChange={setApiKey}
                  inputLabel={`${label} API key`}
                  placeholder={`Enter ${providerKeys[id] ? 'new ' : ''}${label} API key`}
                />
                {error ? <p role="alert" className="mt-2 text-xs text-red-300">{error}</p> : null}
                <div className="mt-3 flex items-center justify-end gap-3">
                  {providerKeys[id] ? (
                    <button
                      type="button"
                      onClick={() => void saveKey(id, '')}
                      className="mr-auto text-xs text-red-300 hover:underline disabled:opacity-45"
                    >
                      Remove key
                    </button>
                  ) : null}
                  <button
                    type="submit"
                    disabled={!apiKey.trim()}
                    className="rounded-full bg-[#3b6b8a] px-4 py-2 text-xs font-medium text-[#eaf0f6] hover:bg-[#4a7d9e] disabled:opacity-40"
                  >
                    {providerKeys[id] ? 'Replace key' : 'Save key'}
                  </button>
                </div>
              </fieldset>
            </form>
          ) : null}
        </div>
      ))}
    </section>
  )
}
