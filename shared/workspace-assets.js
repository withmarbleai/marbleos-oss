export const WORKSPACE_ASSET_PROTOCOL = 'marble-workspace'
export const WORKSPACE_ASSET_HOST = 'workspace'

function decodeUrlPathSegment(segment) {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

export function buildWorkspaceAssetBaseHref(currentFilePath) {
  const directorySegments = currentFilePath
    .split('/')
    .slice(0, -1)
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))

  const directoryPath = directorySegments.length > 0 ? `${directorySegments.join('/')}/` : ''

  return `${WORKSPACE_ASSET_PROTOCOL}://${WORKSPACE_ASSET_HOST}/${directoryPath}`
}

export function decodeWorkspaceAssetUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== `${WORKSPACE_ASSET_PROTOCOL}:`) {
      return null
    }

    const segments = []
    if (parsed.hostname && parsed.hostname !== WORKSPACE_ASSET_HOST) {
      segments.push(decodeUrlPathSegment(parsed.hostname))
    }

    segments.push(
      ...parsed.pathname
        .replace(/^\/+/, '')
        .split('/')
        .filter(Boolean)
        .map((segment) => decodeUrlPathSegment(segment)),
    )

    const relativePath = segments.join('/')
    return relativePath || null
  } catch {
    return null
  }
}
