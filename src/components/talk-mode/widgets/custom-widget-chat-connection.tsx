import { Check } from 'lucide-react'
import { IntegrationConnectionButtons } from '../integration-connection-buttons'
import type { ComposioConnectionActions } from '../use-composio-connection-actions'
import { getWidgetConnectionIconUrl } from './custom-widget-connection-model'
import './custom-widget-chat-connection.css'

function getConnectionDescription(integration: ComposioIntegrationDetail) {
  if (integration.auth.type !== 'credentials') {
    return integration.description
  }

  const requirement = integration.auth.scheme === 'API_KEY'
    ? 'Requires an API key.'
    : 'Requires credentials.'
  return `${requirement} ${integration.description}`
}

export function CustomWidgetChatConnection({
  integration,
  actions,
}: {
  integration: ComposioIntegrationDetail
  actions: ComposioConnectionActions
}) {
  const connection = actions.connections.find(
    (candidate) => candidate.toolkitSlug === integration.toolkitSlug,
  ) ?? { ...integration, connectionStatus: 'not_connected' as const }
  const connected = connection.connectionStatus === 'connected'

  return (
    <section
      className="widget-chat-connection"
      aria-label={`Connect ${integration.name}`}
      data-widget-chat-connection={integration.toolkitSlug}
    >
      <div className="widget-chat-connection__identity">
        <img
          src={getWidgetConnectionIconUrl(integration.logoUrl)}
          alt=""
          className="widget-chat-connection__icon"
        />
        <div className="widget-chat-connection__copy">
          <p className="widget-chat-connection__name">{integration.name}</p>
          <p className="widget-chat-connection__description">
            {getConnectionDescription(integration)}
          </p>
        </div>
      </div>

      {connected ? (
        <p className="widget-chat-connection__status" role="status">
          <Check aria-hidden="true" className="size-3.5 shrink-0" />
          Connected
        </p>
      ) : (
        <div className="widget-chat-connection__actions">
          <IntegrationConnectionButtons
            integration={connection}
            actions={actions}
          />
        </div>
      )}
    </section>
  )
}
