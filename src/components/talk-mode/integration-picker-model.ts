import type { ToolGroup } from '../apps-panel-model'

export type ComposioToolkitCategory = {
  id: string
  name: string
  count: number
}

export const COMPOSIO_TOOLKIT_TOTAL_COUNT = 1052

export const COMPOSIO_TOOLKIT_CATEGORIES: ComposioToolkitCategory[] = [
  { id: 'developer-tools-devops', name: 'Developer Tools & DevOps', count: 130 },
  {
    id: 'collaboration-communication',
    name: 'Collaboration & Communication',
    count: 59,
  },
  { id: 'ai-machine-learning', name: 'AI & Machine Learning', count: 83 },
  {
    id: 'document-file-management',
    name: 'Document & File Management',
    count: 79,
  },
  {
    id: 'productivity-project-management',
    name: 'Productivity & Project Management',
    count: 155,
  },
  { id: 'crm', name: 'CRM', count: 48 },
  { id: 'analytics-data', name: 'Analytics & Data', count: 52 },
  { id: 'entertainment-media', name: 'Entertainment & Media', count: 21 },
  { id: 'education-lms', name: 'Education & LMS', count: 14 },
  {
    id: 'design-creative-tools',
    name: 'Design & Creative Tools',
    count: 33,
  },
  {
    id: 'marketing-social-media',
    name: 'Marketing & Social Media',
    count: 99,
  },
  { id: 'scheduling-booking', name: 'Scheduling & Booking', count: 20 },
  { id: 'e-commerce', name: 'E-commerce', count: 35 },
  { id: 'finance-accounting', name: 'Finance & Accounting', count: 58 },
  {
    id: 'sales-customer-support',
    name: 'Sales & Customer Support',
    count: 71,
  },
  { id: 'hr-recruiting', name: 'HR & Recruiting', count: 15 },
  { id: 'social-media', name: 'Social Media', count: 7 },
  { id: 'workflow-automation', name: 'Workflow Automation', count: 39 },
  { id: 'data-analytics', name: 'Data & Analytics', count: 118 },
  {
    id: 'advertising-marketing',
    name: 'Advertising & Marketing',
    count: 20,
  },
]

export type ComposioCategoryCatalog = {
  allToolkitSlugs: string[]
  integrations: Record<string, ComposioIntegrationDefinition>
  categories: Array<{
    id: string
    toolkitSlugs: string[]
  }>
}

export function selectStaticCatalogIntegrations(
  catalog: ComposioCategoryCatalog,
  categoryId: string | null,
  search: string,
  sort: 'usage' | 'alphabetically',
) {
  const normalizedSearch = search.trim().toLocaleLowerCase()
  const category = categoryId
    ? catalog.categories.find((candidate) => candidate.id === categoryId)
    : null
  const toolkitSlugs =
    categoryId ? category?.toolkitSlugs ?? [] : catalog.allToolkitSlugs
  const integrations = toolkitSlugs
    .map((toolkitSlug) => catalog.integrations[toolkitSlug])
    .filter((integration) => {
      if (!integration || !normalizedSearch) {
        return Boolean(integration)
      }
      return [
        integration.toolkitSlug,
        integration.name,
        integration.description,
      ].some((value) => value.toLocaleLowerCase().includes(normalizedSearch))
    }) as ComposioIntegrationDefinition[]

  return sort === 'alphabetically'
    ? integrations.toSorted((left, right) => left.name.localeCompare(right.name))
    : integrations
}

export const COMPOSIO_TOOL_GROUP_PREFIX = 'composio_toolkit_'
const COMPOSIO_TOOL_GROUP_COLOR = '#7aacca'

export function getComposioToolGroupId(toolkitSlug: string) {
  return `${COMPOSIO_TOOL_GROUP_PREFIX}${toolkitSlug}`
}

export function buildConnectedComposioToolGroups(
  connections: ComposioIntegration[],
): ToolGroup[] {
  return connections
    .filter((integration) => integration.connectionStatus === 'connected')
    .map((integration) => ({
      id: getComposioToolGroupId(integration.toolkitSlug),
      name: integration.name,
      iconUrl: integration.logoUrl,
      color: COMPOSIO_TOOL_GROUP_COLOR,
      tools: [
        {
          name: integration.toolkitSlug,
          displayName: integration.name,
          description: integration.description,
          examples: [],
        },
      ],
    }))
}

export function subscribeToComposioStartupSync(
  api: Pick<typeof window.marble, 'onComposioStartupSyncFinished' | 'readComposioStartupSync'>,
  onSync: (result: ComposioStartupSyncEvent) => void,
  onError: (error: unknown) => void,
) {
  // A live notification during the initial read supersedes the saved state.
  let awaitingInitial = true
  const unsubscribe = api.onComposioStartupSyncFinished((result) => {
    awaitingInitial = false
    onSync(result)
  })
  void api.readComposioStartupSync().then(
    (result) => {
      if (awaitingInitial) onSync(result)
    },
    (error) => {
      if (awaitingInitial) onError(error)
    },
  )

  return () => {
    awaitingInitial = false
    unsubscribe()
  }
}

export function upsertConnection(
  current: ComposioIntegration[],
  connection: ComposioIntegration,
) {
  const remaining = current.filter(
    (integration) => integration.toolkitSlug !== connection.toolkitSlug,
  )
  return [...remaining, connection].sort((left, right) =>
    left.name.localeCompare(right.name),
  )
}

export async function reconcilePolledConnection(
  current: ComposioIntegration[],
  state: ComposioConnectionState,
  synchronize: (next: ComposioIntegration[]) => Promise<boolean>,
) {
  const result = await reconcilePolledConnections(
    current,
    [state],
    synchronize,
  )
  return {
    connections: result.connections,
    keepPolling:
      result.connections.find(
        (integration) => integration.toolkitSlug === state.toolkitSlug,
      )?.connectionStatus === 'connecting',
  }
}

export async function reconcilePolledConnections(
  current: ComposioIntegration[],
  states: ComposioConnectionState[],
  synchronize: (next: ComposioIntegration[]) => Promise<boolean>,
) {
  const statesByToolkitSlug = new Map(
    states.map((state) => [state.toolkitSlug, state]),
  )
  for (const toolkitSlug of statesByToolkitSlug.keys()) {
    if (
      !current.some(
        (integration) => integration.toolkitSlug === toolkitSlug,
      )
    ) {
      throw new Error('Marble lost an integration connection being checked.')
    }
  }
  let connectedStateChanged = false
  const next = current.map((integration) => {
    const state = statesByToolkitSlug.get(integration.toolkitSlug)
    if (!state) {
      return integration
    }
    if (
      integration.connectionStatus === 'connecting' &&
      state.connectionStatus === 'not_connected'
    ) {
      return integration
    }
    if (integration.connectionStatus === state.connectionStatus) {
      return integration
    }
    if (
      integration.connectionStatus !== 'connected' &&
      state.connectionStatus === 'connected'
    ) {
      connectedStateChanged = true
    }
    return { ...integration, connectionStatus: state.connectionStatus }
  })
  const reconciled = next.some(
    (integration, index) => integration !== current[index],
  )
    ? next
    : current

  if (connectedStateChanged && !(await synchronize(reconciled))) {
    return { connections: current }
  }
  return { connections: reconciled }
}
