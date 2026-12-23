import { Check } from 'lucide-react'
import type { ToolGroup } from '../../apps-panel-model'
import { STATIC_COMPOSIO_CATEGORY_CATALOG } from '../composio-static-catalog'
import { COMPOSIO_TOOL_GROUP_PREFIX } from '../integration-picker-model'
import { IntegrationConnectionButtons } from '../integration-connection-buttons'
import type { ComposioConnectionActions } from '../use-composio-connection-actions'
import type { TalkCustomWidgetTemplateConnection } from './custom-feed-widget-templates'
import { getWidgetProviderSetupMessage, resolveWidgetConnections } from './custom-widget-connection-model'

export function WidgetConnectionControls({
  requirements, availableConnections, actions, onBrowseConnections, onSelect,
  selectLabel = 'Use template', disabled = false,
}: {
  requirements: TalkCustomWidgetTemplateConnection[]
  availableConnections: ToolGroup[]
  actions: ComposioConnectionActions
  onBrowseConnections: () => void
  onSelect: (connectionIds: string[]) => void
  selectLabel?: string
  disabled?: boolean
}) {
  const resolved = resolveWidgetConnections(requirements, availableConnections)
  const ready = resolved.length > 0 && resolved.every((requirement) => requirement.connection)
  return (
    <div className="mt-auto space-y-3 pt-4">
      {resolved.map((requirement) => {
        const toolkitSlug = requirement.id.startsWith(COMPOSIO_TOOL_GROUP_PREFIX)
          ? requirement.id.slice(COMPOSIO_TOOL_GROUP_PREFIX.length) : null
        const definition = requirement.integration ?? (toolkitSlug ? STATIC_COMPOSIO_CATEGORY_CATALOG.integrations[toolkitSlug] : null)
        const integration = definition ? actions.connections.find((candidate) => candidate.toolkitSlug === toolkitSlug)
          ?? { ...definition, connectionStatus: 'not_connected' as const } : null
        const setupMessage = !requirement.connection
          ? getWidgetProviderSetupMessage([requirement.id], availableConnections)
          : null
        const connecting = integration?.connectionStatus === 'connecting'
        const busy = toolkitSlug ? actions.busyToolkitSlugs.has(toolkitSlug) : false
        return (
          <div key={requirement.id} className="flex flex-col items-stretch gap-2" data-widget-connection={requirement.id}>
            {resolved.length > 1 ? (
              <div className="flex min-w-0 items-center gap-2">
                <span className="text-[11px] text-[color:var(--talk-widget-secondary-text)]" role="status">
                  {requirement.name}{' '}
                  {requirement.connection ? 'ready' : busy ? 'starting...' : connecting ? 'connecting...' : integration?.connectionStatus === 'expired' ? 'connection expired' : ''}
                </span>
                {requirement.connection ? <Check className="size-3 text-[#7bd89a]" /> : null}
              </div>
            ) : null}
            {!requirement.connection && requirement.integration?.auth.type === 'credentials' ? (
              <p className="text-[11px] text-[color:var(--talk-widget-secondary-text)]">
                {requirement.name}: {requirement.integration.auth.scheme === 'API_KEY' ? 'API key' : 'Credentials'} required
              </p>
            ) : null}
            {setupMessage ? (
              <p className="text-[11px] text-[color:var(--talk-widget-secondary-text)]">
                {requirement.name}: {setupMessage}
              </p>
            ) : !requirement.connection ? integration ? (
              <IntegrationConnectionButtons
                integration={integration}
                actions={actions}
                connectLabel={`Connect ${requirement.name}`}
              />
            ) : (
              <button type="button" onClick={onBrowseConnections} className="rounded-full border border-[color:var(--talk-accent-border)] px-3 py-1.5 text-[11px] font-semibold text-[color:var(--talk-widget-heading-text)]">
                Set up {requirement.name}
              </button>
            ) : null}
          </div>
        )
      })}
      {ready ? (
        <div className="flex justify-end">
          <button type="button" disabled={disabled} onClick={() => onSelect([...new Set(resolved.map((requirement) => requirement.connection!.id))])}
            className="rounded-full border border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-button)] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[color:var(--talk-accent-button-hover)] disabled:opacity-45">
            {selectLabel}
          </button>
        </div>
      ) : null}
    </div>
  )
}
