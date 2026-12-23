import type { AiProviderId } from '../lib/ai-connection-draft'

export type ChatGptAccountsProps = {
  codexAuthStatus: CodexAuthStatus | null
  onSignOutChatGpt: () => Promise<void>
  onSaveAiConnection: (providerId?: AiProviderId, clientId?: string) => Promise<boolean>
  busy: boolean
}

export function ChatGptConsent() {
  return (
    <p className="text-xs leading-5 text-[#b4c3d0]">
      By connecting, you authorize Marble to use your ChatGPT plan for AI features,
      including automatic suggestions and background widget refreshes.
    </p>
  )
}

export function ChatGptAccounts({
  codexAuthStatus,
  onSignOutChatGpt,
  onSaveAiConnection,
  busy,
}: ChatGptAccountsProps) {
  return (
    <div className="my-4 space-y-3">
      <ChatGptConsent />
      {codexAuthStatus?.chatGptAccounts.map(({ clientId, label, active }) => (
        <div key={clientId} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/8 bg-black/15 px-3 py-2.5">
          <div className="min-w-0 flex-1 basis-32">
            <p className="break-words text-sm font-medium text-[#e4e8ed]">{label}</p>
            {active ? (
              <p className="text-xs text-[#9dbf9d]">Connected</p>
            ) : null}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onSaveAiConnection('marble', clientId)}
            className="rounded-full border border-white/10 px-3 py-1.5 text-xs font-medium text-[#bdcbd6] hover:bg-white/8 disabled:opacity-45"
          >
            {active ? 'Reconnect' : 'Connect'}
          </button>
          {active ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onSignOutChatGpt()}
              className="text-xs text-[#bdcbd6] hover:underline disabled:opacity-45"
            >
              Sign out
            </button>
          ) : null}
        </div>
      ))}
    </div>
  )
}
