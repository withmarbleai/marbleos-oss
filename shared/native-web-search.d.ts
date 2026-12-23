export const NATIVE_WEB_SEARCH_BUILTIN_ID: '__builtin_web_search'
export const LEGACY_GOOGLE_SEARCH_GROUP_ID: 'curated_app_google_search_results'

export function normalizeNativeWebSearchGroupId(
  groupId: string | null | undefined,
): string

export function normalizeNativeWebSearchAppId(
  appId: string | null | undefined,
): string

export function supportsNativeWebSearch(
  providerId: string | null | undefined,
): boolean

export function getCodexWebSearchMode(
  providerId: string | null | undefined,
): 'live' | 'disabled'

export function assertNativeWebSearchSupported(
  groupIds: string[] | null | undefined,
  providerId: string | null | undefined,
): void
