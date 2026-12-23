import { normalizeNativeWebSearchAppId } from '../../shared/native-web-search.js'

export function normalizeThreadAppId(appId: string | null | undefined) {
  const normalizedAppId = normalizeNativeWebSearchAppId(appId)
  if (!normalizedAppId) {
    return ''
  }

  return normalizedAppId.split('::')[0]?.trim() ?? ''
}

export function getThreadAppIdParts(appId: string | null | undefined) {
  const baseAppId = normalizeThreadAppId(appId)
  if (!baseAppId) {
    return []
  }

  const seen = new Set<string>()
  const parts: string[] = []

  for (const rawPart of baseAppId.split('+')) {
    const part = rawPart.trim()
    if (!part || seen.has(part)) {
      continue
    }

    seen.add(part)
    parts.push(part)
  }

  return parts
}

export function resolveThreadAppGroups<T extends { id: string }>(
  appId: string | null | undefined,
  groupsById: Map<string, T>,
) {
  return getThreadAppIdParts(appId)
    .map((groupId) => groupsById.get(groupId))
    .filter((group): group is T => Boolean(group))
}

export function resolveThreadAppItemId<T extends { id: string }>(
  appId: string | null | undefined,
  groupsById: Map<string, T>,
) {
  const groupIds = getThreadAppIdParts(appId)
  if (groupIds.length === 0) {
    return null
  }

  const groups = resolveThreadAppGroups(appId, groupsById)
  if (groups.length !== groupIds.length) {
    return null
  }

  if (groups.length === 1) {
    return groups[0].id
  }

  return groupIds.join('+')
}
