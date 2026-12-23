import { useEffect, useState } from 'react'
import { ApiKeyInput } from './api-key-input'
import { ModalLayer } from './modal-layer'
import type { ProviderKeySettingsProps } from './provider-key-settings'

const DISMISSED_KEY = 'marbleos:desktop:apify-setup-dismissed:v1'

type ApifySetupDialogProps = Pick<ProviderKeySettingsProps, 'onSetProviderKey'> & {
  hasKey: boolean
}

export function ApifySetupDialog({ hasKey, onSetProviderKey }: ApifySetupDialogProps) {
  const [dismissed, setDismissed] = useState(
    () => hasKey || window.localStorage.getItem(DISMISSED_KEY) === '1',
  )
  const [apiKey, setApiKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (dismissed) window.localStorage.setItem(DISMISSED_KEY, '1')
  }, [dismissed])

  function dismiss() {
    setApiKey('')
    setDismissed(true)
  }

  async function continueSetup() {
    if (saving) return
    const key = apiKey.trim()
    if (!key) {
      dismiss()
      return
    }

    setSaving(true)
    setError('')
    try {
      await onSetProviderKey({ provider: 'apify', apiKey: key })
      dismiss()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to save the Apify key.')
    } finally {
      setSaving(false)
    }
  }

  if (dismissed || hasKey) return null

  return (
    <ModalLayer
      labelledBy="apify-setup-title"
      describedBy="apify-setup-description"
      onDismiss={dismiss}
      dismissDisabled={saving}
      dismissOnBackdrop={false}
      positionClassName="fixed"
      zIndexClassName="z-[100]"
      panelClassName="w-full max-w-[440px] rounded-[24px] border border-white/10 bg-[#1c242b] p-6 shadow-2xl"
    >
      <h2 id="apify-setup-title" className="font-serif text-2xl text-[#f1efe6]">
        Set up Apify
      </h2>
      <p id="apify-setup-description" className="mt-2 text-sm leading-6 text-[#bdcbd6]">
        Marble uses Apify to collect data from websites. Add your API token if you have one,
        or leave this blank and click OK. You can add it later in Settings under API keys.
      </p>
      <form onSubmit={(event) => {
        event.preventDefault()
        void continueSetup()
      }}>
        <fieldset disabled={saving}>
          <ApiKeyInput
            value={apiKey}
            onChange={setApiKey}
            placeholder="Apify API key (optional)"
            inputLabel="Apify API key"
            className="mt-5"
          />
          <p className="mt-2 text-xs leading-5 text-[#9faeb9]">
            Your key is encrypted on this device. Apify may charge for use.
          </p>
          {error ? <p role="alert" className="mt-2 text-sm text-red-300">{error}</p> : null}
          <div className="mt-5 flex items-center justify-between gap-3">
            <a
              href="https://docs.apify.com/account/api-tokens"
              target="_blank"
              rel="noreferrer"
              className="text-xs text-[#9ec9e3] hover:underline"
            >
              How to get an API token
            </a>
            <button
              type="submit"
              className="rounded-full bg-[#3b6b8a] px-6 py-2 text-sm font-medium text-white hover:bg-[#4a7d9e] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'OK'}
            </button>
          </div>
        </fieldset>
      </form>
    </ModalLayer>
  )
}
