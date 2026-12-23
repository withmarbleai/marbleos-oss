import {
  CONNECTED_APIFY_ACTOR_GROUP_PREFIX,
  getRequiredProviderKey,
  SHARED_CURATED_APIFY_SERVER_NAME,
  getCuratedApifyAppByToolName,
  listCuratedApifyApps,
  type CuratedApifyAppDefinition,
} from '../lib/curated-apify-apps'
import { listBuiltinAppDefinitions } from '../lib/builtin-apps'
import { getMcpIconUrl, getMcpServerDisplayIconUrl } from '../../shared/mcp-icons.js'
import { BROWSE_CATALOG } from './browse-catalog'
import { MCP_SERVER_TOOL_EXAMPLES_BY_SERVER } from './apps-panel-prompts'

export type AppExplorerExample = {
  label: string
  prompt: string
}

export type AppExplorerTool = {
  name?: string
  displayName: string
  description: string
  iconUrl?: string
  inputSchema?: Record<string, unknown>
  examples: AppExplorerExample[]
}

export type AppIconName = 'image' | 'file-code'

export type ToolGroup = {
  id: string
  name: string
  mcpServerName?: string
  iconUrl: string
  iconName?: AppIconName
  color: string
  tools: AppExplorerTool[]
}

export { CONNECTED_APIFY_ACTOR_GROUP_PREFIX, getRequiredProviderKey }

export function hasToolProviderKey(
  groupId: string,
  keys: Pick<BootstrapPayload['providerKeys'], 'apify' | 'openai'>,
) {
  const provider = getRequiredProviderKey(groupId)
  return provider === null || keys[provider]
}

export function getConnectedApifyActorGroupId(actorId: string) {
  return `${CONNECTED_APIFY_ACTOR_GROUP_PREFIX}${actorId}`
}

export function buildConnectedApifyActorToolGroups(
  actors: ConnectedApifyActor[],
): ToolGroup[] {
  return actors.map((actor) => ({
    id: getConnectedApifyActorGroupId(actor.actorId),
    name: actor.title,
    mcpServerName: SHARED_CURATED_APIFY_SERVER_NAME,
    iconUrl: actor.pictureUrl ?? appAsset('icons/web-search.svg'),
    color: '#7aacca',
    tools: [
      {
        name: 'run_apify_actor',
        displayName: actor.title,
        description: actor.description || `Run ${actor.actorId} through Apify.`,
        inputSchema: actor.inputSchema,
        examples: [],
      },
    ],
  }))
}

export type MergedOrb = {
  id: string
  groups: ToolGroup[]
}

export type FileContext = {
  fileName: string
  relativePath: string
  type?: 'file' | 'directory'
  mimeType?: string
  size?: number
  attachmentMode?: 'full' | 'filename-only'
  attachmentSkipReasons?: string[]
  recursiveItemCount?: number
  contentPreview?: string
}

export type OrbItem =
  | { kind: 'single'; group: ToolGroup }
  | { kind: 'merged'; orb: MergedOrb }
  | { kind: 'file-contextualized'; orb: MergedOrb; files: FileContext[] }

const DEFAULT_GROUP_COLOR = '#7aacca'

function appAsset(path: string) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`
}

const MCP_SERVER_REGISTRY: Record<
  string,
  {
    name: string
    iconUrl: string
    color: string
    toolExamples?: Record<string, AppExplorerExample[]>
  }
> = {
  openai_docs: {
    name: 'OpenAI Docs',
    iconUrl: appAsset('icons/web-search.svg'),
    color: '#4a90d9',
  },
  context7: {
    name: 'Context7',
    iconUrl: appAsset('icons/web-search.svg'),
    color: '#4a90d9',
  },
  apify: {
    name: 'Apify',
    iconUrl: appAsset('icons/web-search.svg'),
    color: '#7aacca',
  },
  playwright: {
    name: 'Playwright',
    iconUrl: appAsset('icons/html.svg'),
    color: '#45ba63',
  },
  reddit: {
    name: 'Reddit',
    iconUrl: appAsset('icons/reddit.png'),
    color: '#ff5700',
    toolExamples: MCP_SERVER_TOOL_EXAMPLES_BY_SERVER.reddit,
  },
}

const BROWSE_TOOL_GROUP_IDS = new Set(
  BROWSE_CATALOG.flatMap((item) => (item.browseAppId ? [item.browseAppId] : [])),
)

function buildBuiltinToolGroups() {
  return listBuiltinAppDefinitions().map((definition) => ({
    id: definition.id,
    name: definition.name,
    iconUrl: appAsset(definition.iconPath),
    color: definition.color,
    tools: definition.capabilities.map((capability) => ({
      displayName: capability.displayName,
      description: capability.description,
      examples: capability.examples,
    })),
  })) satisfies ToolGroup[]
}

/* ------------------------------------------------------------------ */
/*  Built-in tool groups                                             */
/* ------------------------------------------------------------------ */

export const BUILTIN_TOOL_GROUPS: ToolGroup[] = buildBuiltinToolGroups()

export function isBuiltinGroup(group: ToolGroup) {
  return group.id.startsWith('__builtin_')
}

export function isBuiltinOrb(item: OrbItem) {
  return orbGroups(item).every(isBuiltinGroup)
}

function formatLabelFromKey(value: string) {
  return value
    .split(/[_-]/)
    .filter(Boolean)
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(' ')
}

function blendColors(colors: string[]) {
  if (colors.length === 0) return DEFAULT_GROUP_COLOR
  if (colors.length === 1) return colors[0]

  let r = 0
  let g = 0
  let b = 0

  for (const hex of colors) {
    const clean = hex.replace('#', '')
    r += parseInt(clean.slice(0, 2), 16)
    g += parseInt(clean.slice(2, 4), 16)
    b += parseInt(clean.slice(4, 6), 16)
  }

  const n = colors.length
  const toHex = (v: number) =>
    Math.round(v / n)
      .toString(16)
      .padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

function buildGenericMcpToolGroup(
  serverName: string,
  status: CodexMcpServerStatus,
  includeUncatalogedMcp: boolean,
) {
  const toolEntries = Object.entries(status.tools ?? {})
  if (toolEntries.length === 0) {
    return null
  }

  const registry = MCP_SERVER_REGISTRY[serverName]
  const groupId = `mcp_${serverName}`
  if (!includeUncatalogedMcp && !BROWSE_TOOL_GROUP_IDS.has(groupId)) {
    return null
  }

  const displayName =
    registry?.name ||
    status.serverInfo?.title?.trim() ||
    status.displayMetadata?.displayName ||
    formatLabelFromKey(serverName)
  const displayIconUrl = getMcpServerDisplayIconUrl(status)

  const tools: AppExplorerTool[] = toolEntries
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([toolName, tool]) => {
      const toolIconUrl = getMcpIconUrl(tool.icons)
      return {
        name: toolName,
        displayName:
          tool.title?.trim() ||
          tool.annotations?.title?.trim() ||
          formatLabelFromKey(toolName),
        description:
          tool.description?.trim() || `Available through the ${displayName} MCP server.`,
        ...(toolIconUrl ? { iconUrl: toolIconUrl } : {}),
        ...(tool.inputSchema && typeof tool.inputSchema === 'object'
          ? { inputSchema: tool.inputSchema }
          : {}),
        examples: registry?.toolExamples?.[toolName] ?? [],
      }
    })

  return {
    id: groupId,
    name: displayName,
    mcpServerName: serverName,
    iconUrl:
      displayIconUrl ?? registry?.iconUrl ?? appAsset('icons/web-search.svg'),
    color: registry?.color ?? DEFAULT_GROUP_COLOR,
    tools,
  } satisfies ToolGroup
}

function buildCuratedApifyToolGroup(
  app: CuratedApifyAppDefinition,
  tool?: CodexMcpToolStatus,
) {
  return {
    id: app.groupId,
    name: app.groupName,
    iconUrl: appAsset(app.iconPath),
    color: app.color,
    tools: [
      {
        name: app.toolName,
        displayName: tool?.title?.trim() || app.title,
        description: tool?.description?.trim() || app.description,
        iconUrl: appAsset(app.iconPath),
        examples: app.toolExamples,
      },
    ],
  } satisfies ToolGroup
}

function buildCuratedApifyToolGroupsFromStatus(
  status: CodexMcpServerStatus,
  installedCuratedAppIds: Set<string>,
  options: { includeUntracked: boolean },
) {
  const groups: ToolGroup[] = []

  for (const [toolName, tool] of Object.entries(status.tools ?? {}).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const app = getCuratedApifyAppByToolName(toolName)
    if (!app) {
      continue
    }

    if (!options.includeUntracked && !installedCuratedAppIds.has(app.id)) {
      continue
    }

    groups.push(buildCuratedApifyToolGroup(app, tool))
  }

  return groups
}

const HIDDEN_MCP_SERVERS = new Set([
  'codex_apps',
  'codex-apps',
  'marble_tools',
  'marble-tools',
  'marble_managed_composio',
])

export function buildToolGroups(
  serverStatusMap: Map<string, CodexMcpServerStatus>,
  installedCuratedAppIds: string[] = [],
  options?: { includeUncatalogedMcp?: boolean },
) {
  const groupsById = new Map<string, ToolGroup>()
  const installedCuratedAppIdSet = new Set(installedCuratedAppIds)
  const includeUncatalogedMcp = options?.includeUncatalogedMcp ?? false

  for (const app of listCuratedApifyApps()) {
    if (installedCuratedAppIdSet.has(app.id)) {
      groupsById.set(app.groupId, buildCuratedApifyToolGroup(app))
    }
  }

  for (const [serverName, status] of serverStatusMap) {
    if (HIDDEN_MCP_SERVERS.has(serverName)) {
      continue
    }

    if (
      serverName === SHARED_CURATED_APIFY_SERVER_NAME ||
      Object.keys(status.tools ?? {}).some((toolName) => Boolean(getCuratedApifyAppByToolName(toolName)))
    ) {
      for (const group of buildCuratedApifyToolGroupsFromStatus(
        status,
        installedCuratedAppIdSet,
        {
          includeUntracked: serverName !== SHARED_CURATED_APIFY_SERVER_NAME,
        },
      )) {
        groupsById.set(group.id, group)
      }
      continue
    }

    const group = buildGenericMcpToolGroup(
      serverName,
      status,
      includeUncatalogedMcp,
    )
    if (group) {
      groupsById.set(group.id, group)
    }
  }

  return Array.from(groupsById.values()).sort((a, b) => a.name.localeCompare(b.name))
}

export function orbId(item: OrbItem) {
  if (item.kind === 'single') return item.group.id
  if (item.kind === 'file-contextualized') {
    const fileKey = item.files
      .map((file) => file.relativePath)
      .sort()
      .join('::')
    return `${item.orb.id}::${fileKey}`
  }
  return item.orb.id
}

export function orbGroups(item: OrbItem) {
  if (item.kind === 'single') return [item.group]
  return item.orb.groups
}

export function orbTools(item: OrbItem) {
  return orbGroups(item).flatMap((g) => g.tools)
}

export function orbName(item: OrbItem) {
  const groups = orbGroups(item)
  const base = groups.map((g) => g.name).join(' + ')
  if (item.kind === 'file-contextualized') {
    const [firstFile, secondFile, ...rest] = item.files

    if (!firstFile) {
      return base
    }

    const fileLabel = [firstFile.fileName, secondFile?.fileName, rest.length > 0 ? `+${rest.length} more` : null]
      .filter((part): part is string => Boolean(part))
      .join(' + ')

    return `${fileLabel} + ${base}`
  }
  return base
}

export function orbColor(item: OrbItem) {
  const groups = orbGroups(item)
  return blendColors(groups.map((g) => g.color))
}

export function orbFileContexts(item: OrbItem): FileContext[] {
  return item.kind === 'file-contextualized' ? item.files : []
}
