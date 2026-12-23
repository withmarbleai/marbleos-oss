import { Check, Copy, LoaderCircle } from 'lucide-react'
import type { ComposioConnectionActions } from './use-composio-connection-actions'

export function IntegrationConnectionButtons({
  integration,
  actions,
  connectLabel = 'Connect',
}: {
  integration: ComposioIntegration
  actions: ComposioConnectionActions
  connectLabel?: string
}) {
  const { toolkitSlug, connectionStatus } = integration
  const connected = connectionStatus === 'connected'
  const connecting = connectionStatus === 'connecting'
  const busy = actions.busyToolkitSlugs.has(toolkitSlug)
  const copyStatus = actions.connectionLinkCopyState?.toolkitSlug === toolkitSlug
    ? actions.connectionLinkCopyState.status : 'idle'
  const copyBusy = copyStatus === 'copying'

  if (!actions.configured) {
    return (
      <span className="text-[11px] text-[color:var(--talk-widget-secondary-text)]">
        Add a Composio key in Settings to connect.
      </span>
    )
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {connecting ? (
        <button
          type="button"
          aria-label={`Copy ${integration.name} setup link`}
          disabled={busy || actions.connectionLinkCopyBusy}
          onClick={() => void actions.copyLink(toolkitSlug)}
          className="inline-flex min-w-[88px] items-center justify-center gap-1.5 rounded-full border border-[color:var(--talk-foreground-inner-border)] px-3 py-1.5 text-[11px] font-semibold text-[color:var(--talk-widget-heading-text)] transition hover:border-[color:var(--talk-accent-border)] disabled:cursor-not-allowed disabled:opacity-55"
        >
          {copyBusy ? <LoaderCircle className="size-3.5 animate-spin" />
            : copyStatus === 'copied' ? <Check className="size-3.5" />
              : <Copy className="size-3.5" />}
          {copyStatus === 'copied' ? 'Link copied' : copyStatus === 'error' ? 'Copy failed' : 'Copy link'}
        </button>
      ) : null}
      <button
        type="button"
        aria-label={connecting ? `Open ${integration.name} setup` : `${connected ? 'Disconnect' : 'Connect'} ${integration.name}`}
        disabled={busy || actions.connectionLinkCopyBusy || !actions.connectionsReady}
        onClick={() => {
          void (connected
            ? actions.disconnect(toolkitSlug)
            : actions.connect(integration))
        }}
        className={`min-w-[84px] rounded-full border px-3 py-1.5 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-55 ${
          connecting ? 'talk-integration-open-setup-button'
            : connected ? 'talk-integration-disconnect-button'
              : 'border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-button)] text-white hover:bg-[color:var(--talk-accent-button-hover)]'
        }`}
      >
        {busy ? <LoaderCircle className="mx-auto size-3.5 animate-spin" />
          : connecting ? 'Open setup' : connected ? 'Disconnect' : connectLabel}
      </button>
    </div>
  )
}
