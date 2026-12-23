import { CONNECTED_APIFY_ACTOR_GROUP_PREFIX, getRequiredProviderKey, type ToolGroup } from '../../apps-panel-model'
import { STATIC_COMPOSIO_CATEGORY_CATALOG } from '../composio-static-catalog'
import { COMPOSIO_TOOL_GROUP_PREFIX, getComposioToolGroupId } from '../integration-picker-model'
import type { TalkCustomWidgetTemplateConnection } from './custom-feed-widget-templates'
import { getTalkToolIconUrl } from './tool-inventory-model'

export function getWidgetProviderSetupMessage(
  connectionIds: string[],
  availableConnections: ToolGroup[],
) {
  for (const id of connectionIds) {
    const provider = getRequiredProviderKey(id)
    if (!provider || availableConnections.some((connection) => connection.id === id)) continue
    if (provider === 'openai') {
      return 'Add an OpenAI API key in Settings to generate and edit images.'
    }
    if (id.startsWith(CONNECTED_APIFY_ACTOR_GROUP_PREFIX)) {
      return 'Check your Apify token in Settings and connect the Actor in Browse tools.'
    }
    return 'Add an Apify token in Settings to use this tool.'
  }
  return null
}

export function resolveWidgetConnections(
  requirements: TalkCustomWidgetTemplateConnection[],
  availableConnections: ToolGroup[],
) {
  return requirements.map((requirement) => ({
    ...requirement,
    connection: availableConnections.find((connection) => requirement.candidateIds.includes(connection.id)),
  }))
}

export function getRecommendationConnections(
  sources: CustomWidgetRecommendationSource[],
  availableConnections: ToolGroup[],
  integrations: ComposioIntegrationDetail[] = [],
): TalkCustomWidgetTemplateConnection[] {
  return sources.map((source) => {
    if (source.kind === 'composio') {
      const detail = integrations.find((candidate) => candidate.toolkitSlug === source.toolkitSlug)
      const integration = detail ?? STATIC_COMPOSIO_CATEGORY_CATALOG.integrations[source.toolkitSlug]
      if (!integration) throw new Error(`Unknown widget integration: ${source.toolkitSlug}`)
      const id = getComposioToolGroupId(source.toolkitSlug)
      return { id, candidateIds: [id], name: integration.name, iconUrl: integration.logoUrl, integration: detail }
    }
    const connection = availableConnections.find((candidate) => candidate.id === source.connectionId)
    const toolkitSlug = source.connectionId.startsWith(COMPOSIO_TOOL_GROUP_PREFIX)
      ? source.connectionId.slice(COMPOSIO_TOOL_GROUP_PREFIX.length) : null
    const integration = toolkitSlug ? STATIC_COMPOSIO_CATEGORY_CATALOG.integrations[toolkitSlug] : null
    return {
      id: source.connectionId,
      candidateIds: [source.connectionId],
      name: connection?.name ?? integration?.name ?? 'Unavailable connection',
      iconUrl: connection?.iconUrl ?? integration?.logoUrl ?? '',
    }
  })
}

export function getWidgetConnectionIconUrl(iconUrl: string) {
  if (!iconUrl) return ''
  return getTalkToolIconUrl(/^https?:\/\//.test(iconUrl)
    ? iconUrl : `${import.meta.env.BASE_URL}${iconUrl.replace(/^\//, '')}`)
}
