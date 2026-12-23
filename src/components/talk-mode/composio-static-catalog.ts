import categoryCatalog from './composio-category-catalog.json'
import type { ComposioCategoryCatalog } from './integration-picker-model'

export const STATIC_COMPOSIO_CATEGORY_CATALOG =
  categoryCatalog as ComposioCategoryCatalog

export async function getComposioIntegrationsFromConnectionStates(
  states: ComposioConnectionState[],
  readIntegration: (slug: string) => Promise<ComposioIntegrationDefinition>,
) {
  const integrations = await Promise.all(states.map(async (state): Promise<ComposioIntegration> => {
    const definition = STATIC_COMPOSIO_CATEGORY_CATALOG.integrations[state.toolkitSlug]
      ?? await readIntegration(state.toolkitSlug)
    if (definition.toolkitSlug !== state.toolkitSlug) {
      throw new Error(`The integration lookup returned the wrong app for ${state.toolkitSlug}.`)
    }
    return { ...definition, connectionStatus: state.connectionStatus }
  }))
  return integrations.sort((left, right) => left.name.localeCompare(right.name))
}
