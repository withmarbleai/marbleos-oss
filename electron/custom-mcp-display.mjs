import { getMcpIconUrl, getMcpServerIconUrl } from '../shared/mcp-icons.js'
import { readPublicMcpResource } from './custom-mcp-web.mjs'

const NON_BRAND_HOSTNAMES = new Set([
  'github.com',
  'gitlab.com',
  'glama.ai',
  'mcpmarket.com',
  'mcpservers.org',
  'npmjs.com',
  'pypi.org',
  'smithery.ai',
  'www.npmjs.com',
])

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1'])
const SERVICE_SUBDOMAIN_PREFIXES = new Set(['api', 'mcp', 'www'])

function readText(value, maxLength = 500) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

function normalizeHostname(value) {
  const normalized = readText(value, 255).toLowerCase().replace(/\.$/, '')
  if (!normalized || LOCAL_HOSTNAMES.has(normalized)) {
    return null
  }
  if (!/^[a-z0-9.-]+$/.test(normalized) || !normalized.includes('.')) {
    return null
  }
  return normalized
}

export function getBrandDomainFromUrl(value) {
  const normalized = readText(value, 2048)
  if (!normalized) {
    return null
  }

  let url
  try {
    url = new URL(normalized.includes('://') ? normalized : `https://${normalized}`)
  } catch {
    return null
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null
  }

  const hostname = normalizeHostname(url.hostname)
  if (!hostname || NON_BRAND_HOSTNAMES.has(hostname)) {
    return null
  }

  const parts = hostname.split('.')
  while (parts.length > 2 && SERVICE_SUBDOMAIN_PREFIXES.has(parts[0])) {
    parts.shift()
  }
  return parts.join('.')
}

function getCommandBaseName(command) {
  return readText(command, 2048).replaceAll('\\', '/').split('/').pop()?.toLowerCase() ?? ''
}

export function isNpxCommand(command) {
  const baseName = getCommandBaseName(command)
  return baseName === 'npx' || baseName === 'npx.cmd'
}

function formatDisplayName(name) {
  return readText(name, 120)
    .replace(/^mcp[-_]/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
}

export function resolveCustomMcpDisplayMetadata(server, input = {}) {
  const displayName = readText(input.displayName, 120) || formatDisplayName(server.name)
  const description = readText(input.description, 800)
  const sourceUrl = readText(input.sourceUrl, 2048) || null
  const brandDomain =
    getBrandDomainFromUrl(input.brandDomain) ??
    getBrandDomainFromUrl(server.transport?.url) ??
    getBrandDomainFromUrl(sourceUrl)

  return {
    displayName,
    description,
    brandDomain,
    sourceUrl,
    iconSource: null,
    iconUrl: null,
  }
}

function faviconMimeType(bytes) {
  // Leave image decoding to Chromium. Never invoke a native decoder on
  // untrusted website bytes in Electron's main process.
  if (bytes.length < 22) return null
  if (bytes.readUInt32LE(0) === 65536) {
    const count = bytes.readUInt16LE(4)
    const directoryEnd = 6 + count * 16
    if (!count || directoryEnd > bytes.length) return null
    for (let entry = 6; entry < directoryEnd; entry += 16) {
      const length = bytes.readUInt32LE(entry + 8)
      const offset = bytes.readUInt32LE(entry + 12)
      if (!length || offset < directoryEnd || offset + length > bytes.length) return null
    }
    return 'image/x-icon'
  }
  if (bytes.length >= 57 && bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) &&
      bytes.toString('latin1', 12, 16) === 'IHDR' && bytes.subarray(-8, -4).toString() === 'IEND') {
    return 'image/png'
  }
  if (bytes.readUInt16BE(0) === 0xffd8 && bytes.readUInt16BE(bytes.length - 2) === 0xffd9) {
    return 'image/jpeg'
  }
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP' &&
      bytes.readUInt32LE(4) === bytes.length - 8) {
    return 'image/webp'
  }
  return null
}

// Retry missing favicons only after restarting or editing the server.
const attemptedFavicons = new WeakSet()

export async function cacheCustomMcpFavicon(status, metadata, { request } = {}) {
  if (
    !metadata?.brandDomain || metadata.iconUrl || getMcpServerIconUrl(status) ||
    attemptedFavicons.has(metadata)
  ) {
    return false
  }

  attemptedFavicons.add(metadata)
  try {
    const { bytes } = await readPublicMcpResource(`https://${metadata.brandDomain}/favicon.ico`, {
      request,
      signal: AbortSignal.timeout(5_000),
      maxBytes: 256 * 1024,
      accept: 'image/x-icon,image/vnd.microsoft.icon,image/png,image/jpeg,image/webp',
    })
    const mimeType = faviconMimeType(bytes)
    if (!mimeType) return false
    metadata.iconUrl = `data:${mimeType};base64,${bytes.toString('base64')}`
    metadata.iconSource = 'favicon'
    return true
  } catch (error) {
    console.warn('[codex] Could not load MCP favicon.', {
      name: status.name,
      message: error instanceof Error ? error.message : String(error),
    })
    return false
  }
}

export function normalizeCustomMcpDisplayMetadataMap(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {}
  }

  const normalized = {}
  for (const [name, metadata] of Object.entries(value)) {
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
      continue
    }
    const entry = resolveCustomMcpDisplayMetadata({ name }, metadata)
    if (
      metadata.iconSource === 'favicon' &&
      typeof metadata.iconUrl === 'string' &&
      metadata.iconUrl.startsWith('data:')
    ) {
      entry.iconUrl = getMcpIconUrl([{ src: metadata.iconUrl }])
      if (entry.iconUrl) entry.iconSource = 'favicon'
    }
    normalized[name] = entry
  }
  return normalized
}
