export const NATIVE_WEB_SEARCH_BUILTIN_ID = '__builtin_web_search'
export const LEGACY_GOOGLE_SEARCH_GROUP_ID = 'curated_app_google_search_results'

export function normalizeNativeWebSearchGroupId(groupId) {
  const normalizedGroupId = typeof groupId === 'string' ? groupId.trim() : ''
  return normalizedGroupId === LEGACY_GOOGLE_SEARCH_GROUP_ID
    ? NATIVE_WEB_SEARCH_BUILTIN_ID
    : normalizedGroupId
}

export function normalizeNativeWebSearchAppId(appId) {
  const normalizedAppId = typeof appId === 'string' ? appId.trim() : ''
  if (!normalizedAppId) {
    return ''
  }

  const contextSeparatorIndex = normalizedAppId.indexOf('::')
  const baseAppId =
    contextSeparatorIndex >= 0
      ? normalizedAppId.slice(0, contextSeparatorIndex).trim()
      : normalizedAppId
  const contextSuffix =
    contextSeparatorIndex >= 0
      ? normalizedAppId.slice(contextSeparatorIndex)
      : ''
  const seen = new Set()
  const groupIds = []

  for (const rawGroupId of baseAppId.split('+')) {
    const groupId = normalizeNativeWebSearchGroupId(rawGroupId)
    if (!groupId || seen.has(groupId)) {
      continue
    }

    seen.add(groupId)
    groupIds.push(groupId)
  }

  return groupIds.length > 0 ? `${groupIds.join('+')}${contextSuffix}` : ''
}

export function supportsNativeWebSearch(providerId) {
  return providerId === 'marble' || providerId === 'openai'
}

export function getCodexWebSearchMode(providerId) {
  return supportsNativeWebSearch(providerId) ? 'live' : 'disabled'
}

export function assertNativeWebSearchSupported(groupIds, providerId) {
  if (
    Array.isArray(groupIds) &&
    groupIds.includes(NATIVE_WEB_SEARCH_BUILTIN_ID) &&
    !supportsNativeWebSearch(providerId)
  ) {
    throw new Error(
      'Google Search requires a ChatGPT account or an OpenAI API key.',
    )
  }
}
