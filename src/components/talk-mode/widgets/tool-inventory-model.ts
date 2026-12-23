import type { ToolGroup } from '../../apps-panel-model'

const TALK_FILLED_TOOL_ICON_PATTERN =
  /\/(web-search|email|pdf|sheets|slides|html|graphic)\.svg(?=([?#]|$))/

export const TALK_PINNED_TOOL_IDS_STORAGE_KEY =
  'marbleos:talk:pinned-tool-ids:v1'
export const TALK_CACHED_MCP_TOOL_GROUPS_STORAGE_KEY =
  'marbleos:talk:cached-mcp-tool-groups:v2'

export type TalkCachedMcpToolGroup = Pick<
  ToolGroup,
  'id' | 'name' | 'mcpServerName' | 'iconUrl' | 'color'
> & {
  mcpServerName: string
}

export const TALK_TOOL_BUTTON_BASE_CLASS_NAME =
  'grid size-12 place-items-center rounded-[18px] border transition'
export const TALK_TOOL_BUTTON_IDLE_CLASS_NAME =
  'border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-tool-button-background)] hover:border-[color:var(--talk-accent-border)] hover:bg-[color:var(--talk-tool-button-background-hover)]'
export const TALK_TOOL_ICON_CLASS_NAME = 'size-6 rounded-md object-contain'

export function getTalkToolIconUrl(iconUrl: string) {
  return iconUrl.replace(TALK_FILLED_TOOL_ICON_PATTERN, '/$1-light.svg')
}

export function loadTalkPinnedToolIds(
  storage: Pick<Storage, 'getItem'>,
): string[] | null {
  const storedValue = storage.getItem(TALK_PINNED_TOOL_IDS_STORAGE_KEY)
  if (storedValue === null) {
    return null
  }

  const parsedValue: unknown = JSON.parse(storedValue)
  if (
    !Array.isArray(parsedValue) ||
    !parsedValue.every((toolId) => typeof toolId === 'string')
  ) {
    throw new Error('Stored Talk pinned tool IDs must be a string array.')
  }

  return parsedValue
}

export function saveTalkPinnedToolIds(
  storage: Pick<Storage, 'setItem'>,
  pinnedToolIds: string[],
) {
  storage.setItem(
    TALK_PINNED_TOOL_IDS_STORAGE_KEY,
    JSON.stringify(pinnedToolIds),
  )
}

export function loadTalkCachedMcpToolGroups(
  storage: Pick<Storage, 'getItem'>,
): TalkCachedMcpToolGroup[] {
  const storedValue = storage.getItem(TALK_CACHED_MCP_TOOL_GROUPS_STORAGE_KEY)
  if (storedValue === null) {
    return []
  }

  const parsedValue: unknown = JSON.parse(storedValue)
  if (
    !Array.isArray(parsedValue) ||
    !parsedValue.every(
      (group) =>
        group &&
        typeof group === 'object' &&
        typeof group.id === 'string' &&
        typeof group.name === 'string' &&
        typeof group.mcpServerName === 'string' &&
        typeof group.iconUrl === 'string' &&
        typeof group.color === 'string',
    )
  ) {
    throw new Error('Stored Talk MCP tool groups must use the expected fields.')
  }

  return parsedValue as TalkCachedMcpToolGroup[]
}

export function saveTalkCachedMcpToolGroups(
  storage: Pick<Storage, 'setItem'>,
  groups: TalkCachedMcpToolGroup[],
) {
  storage.setItem(
    TALK_CACHED_MCP_TOOL_GROUPS_STORAGE_KEY,
    JSON.stringify(groups),
  )
}

export function cacheTalkMcpToolGroups(
  groups: ToolGroup[],
): TalkCachedMcpToolGroup[] {
  return groups.flatMap((group) =>
    group.mcpServerName
      ? [
          {
            id: group.id,
            name: group.name,
            mcpServerName: group.mcpServerName,
            iconUrl: group.iconUrl,
            color: group.color,
          },
        ]
      : [],
  )
}

export function updateTalkCachedMcpToolGroups(
  current: TalkCachedMcpToolGroup[],
  liveGroups: ToolGroup[],
  configuredMcpServerNames: Set<string> | null,
) {
  const groupsById = new Map(
    current
      .filter(
        (group) =>
          !configuredMcpServerNames ||
          configuredMcpServerNames.has(group.mcpServerName),
      )
      .map((group) => [group.id, group]),
  )

  for (const group of cacheTalkMcpToolGroups(liveGroups)) {
    groupsById.set(group.id, group)
  }

  const next = Array.from(groupsById.values())
  return JSON.stringify(next) === JSON.stringify(current) ? current : next
}

export function mergeTalkCachedMcpToolGroups(
  liveGroups: ToolGroup[],
  cachedMcpGroups: TalkCachedMcpToolGroup[],
) {
  const liveGroupIds = new Set(liveGroups.map((group) => group.id))
  const cachedGroups = cachedMcpGroups
    .filter((group) => !liveGroupIds.has(group.id))
    .map((group) => ({ ...group, tools: [] }) satisfies ToolGroup)

  return [...liveGroups, ...cachedGroups]
}

export function getTalkPinnedToolPresentation(
  pinnedToolIds: string[] | null,
  liveGroups: ToolGroup[],
  cachedMcpGroups: TalkCachedMcpToolGroup[],
) {
  const mergedGroups = mergeTalkCachedMcpToolGroups(
    liveGroups,
    cachedMcpGroups,
  )
  const mergedGroupsById = new Map(mergedGroups.map((group) => [group.id, group]))
  const liveGroupIds = new Set(liveGroups.map((group) => group.id))
  const visiblePinnedToolIds = getTalkPinnedToolIds(
    pinnedToolIds,
    mergedGroups.map((group) => group.id),
  )
  const groups = visiblePinnedToolIds
    .map((toolId) => mergedGroupsById.get(toolId))
    .filter((group): group is ToolGroup => Boolean(group))
  const cachedToolIds = new Set(
    groups
      .filter((group) => !liveGroupIds.has(group.id))
      .map((group) => group.id),
  )

  return { visiblePinnedToolIds, groups, cachedToolIds }
}

export function getTalkPinnedToolIds(
  pinnedToolIds: string[] | null,
  orderedAvailableToolIds: string[],
) {
  const availableToolIds = new Set(orderedAvailableToolIds)
  const requestedToolIds = pinnedToolIds ?? orderedAvailableToolIds
  const nextPinnedToolIds: string[] = []

  for (const toolId of requestedToolIds) {
    if (
      availableToolIds.has(toolId) &&
      !nextPinnedToolIds.includes(toolId)
    ) {
      nextPinnedToolIds.push(toolId)
    }
  }

  return nextPinnedToolIds
}

export function pinTalkTool(pinnedToolIds: string[], toolId: string) {
  if (pinnedToolIds.includes(toolId)) {
    return pinnedToolIds
  }

  return [...pinnedToolIds, toolId]
}

export function pinAvailableTalkTools(
  pinnedToolIds: string[] | null,
  orderedAvailableToolIds: string[],
  toolIds: string[],
) {
  const availableToolIds = new Set(orderedAvailableToolIds)
  return toolIds
    .filter((toolId) => availableToolIds.has(toolId))
    .reduce(
      (current, toolId) => pinTalkTool(current, toolId),
      getTalkPinnedToolIds(pinnedToolIds, orderedAvailableToolIds),
    )
}

export function unpinTalkTool(pinnedToolIds: string[], toolId: string) {
  return pinnedToolIds.filter((pinnedToolId) => pinnedToolId !== toolId)
}
