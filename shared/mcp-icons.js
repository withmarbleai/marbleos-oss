const SAFE_MCP_ICON_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
])

const MAX_INLINE_MCP_ICON_LENGTH = 512 * 1024

function getSafeMcpIconSource(icon) {
  if (!icon || typeof icon.src !== 'string') {
    return null
  }

  const source = icon.src.trim()
  if (!source) {
    return null
  }

  const mimeType =
    typeof icon.mimeType === 'string'
      ? icon.mimeType.trim().toLowerCase()
      : ''
  if (mimeType && !SAFE_MCP_ICON_MIME_TYPES.has(mimeType)) {
    return null
  }

  if (source.startsWith('data:')) {
    const match = source.match(/^data:([^;,]+);base64,/i)
    if (
      !match ||
      !SAFE_MCP_ICON_MIME_TYPES.has(match[1].toLowerCase()) ||
      source.length > MAX_INLINE_MCP_ICON_LENGTH
    ) {
      return null
    }
    return source
  }

  try {
    const url = new URL(source)
    if (url.protocol !== 'https:' || url.username || url.password || /\.svg$/i.test(url.pathname)) {
      return null
    }
    return url.href
  } catch {
    return null
  }
}

export function getMcpIconUrl(icons) {
  for (const icon of Array.isArray(icons) ? icons : []) {
    const source = getSafeMcpIconSource(icon)
    if (source) {
      return source
    }
  }
  return null
}

export function getMcpServerIconUrl(status) {
  const serverIconUrl = getMcpIconUrl(status?.serverInfo?.icons)
  if (serverIconUrl) {
    return serverIconUrl
  }

  for (const tool of Object.values(status?.tools ?? {})) {
    const toolIconUrl = getMcpIconUrl(tool.icons)
    if (toolIconUrl) {
      return toolIconUrl
    }
  }

  return null
}

export function getMcpServerDisplayIconUrl(status) {
  return getMcpServerIconUrl(status) ?? status?.displayMetadata?.iconUrl ?? null
}
