export const RELEASE_CHANNELS = ['development', 'staging', 'prod', 'hotfix']

const RELEASE_CHANNEL_SET = new Set(RELEASE_CHANNELS)

export function normalizeReleaseChannel(value, defaultChannel = 'development') {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : ''
  const normalizedDefault =
    typeof defaultChannel === 'string' ? defaultChannel.trim().toLowerCase() : ''

  if (RELEASE_CHANNEL_SET.has(normalized)) {
    return normalized
  }

  return RELEASE_CHANNEL_SET.has(normalizedDefault) ? normalizedDefault : 'development'
}

export function isReleaseChannel(value) {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return RELEASE_CHANNEL_SET.has(normalized)
}
