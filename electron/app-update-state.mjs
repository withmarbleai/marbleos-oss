export function normalizeAppUpdateVersion(value) {
  return typeof value === 'string' ? value.trim() : ''
}

export function compareAppUpdateVersions(leftValue, rightValue) {
  const left = parseAppUpdateVersionParts(leftValue)
  const right = parseAppUpdateVersionParts(rightValue)
  if (!left || !right) {
    return null
  }

  const length = Math.max(left.length, right.length)
  for (let index = 0; index < length; index += 1) {
    const leftPart = left[index] ?? 0
    const rightPart = right[index] ?? 0
    if (leftPart > rightPart) {
      return 1
    }
    if (leftPart < rightPart) {
      return -1
    }
  }

  return 0
}

function parseAppUpdateVersionParts(value) {
  const version = normalizeAppUpdateVersion(value)
  if (!/^\d+(?:\.\d+)*$/.test(version)) {
    return null
  }

  return version.split('.').map((part) => Number.parseInt(part, 10))
}

export function normalizeAppUpdateUrl(value) {
  const rawUrl = typeof value === 'string' ? value.trim() : ''
  if (!rawUrl) {
    return ''
  }

  try {
    return new URL(rawUrl).toString()
  } catch {
    return ''
  }
}

export function getMacUpdateChannel(arch) {
  if (arch !== 'arm64' && arch !== 'x64') {
    throw new Error(`Unsupported macOS update architecture: ${arch}`)
  }
  return `latest-${arch}`
}

export function getAppUpdateFeedFileName(platform, arch) {
  if (platform === 'darwin') {
    return `${getMacUpdateChannel(arch)}-mac.yml`
  }

  if (platform === 'win32') {
    return 'latest.yml'
  }

  return null
}

export function parseAppUpdateFeedVersion(contents) {
  if (typeof contents !== 'string') {
    return ''
  }

  const match = contents.match(/^version:\s*['"]?([^'"\r\n#]+?)['"]?\s*$/m)
  return normalizeAppUpdateVersion(match?.[1])
}

export function parseAppUpdateConfigUrl(contents) {
  if (typeof contents !== 'string') {
    return ''
  }

  const match = contents.match(/^url:\s*['"]?([^'"\r\n#]+?)['"]?\s*$/m)
  return normalizeAppUpdateUrl(match?.[1])
}

export function resolveActionableAppUpdateVersion(
  updateInfo,
  runningVersion,
  options = {},
) {
  const targetVersion = normalizeAppUpdateVersion(updateInfo?.version)
  if (!targetVersion) {
    return null
  }

  const versionComparison = compareAppUpdateVersions(targetVersion, runningVersion)
  if (versionComparison === 0) {
    return null
  }

  if (versionComparison === -1 && options.allowDowngrade !== true) {
    return null
  }

  if (
    versionComparison === null &&
    targetVersion === normalizeAppUpdateVersion(runningVersion)
  ) {
    return null
  }

  return targetVersion
}

export function resolveDownloadedAppUpdateCacheAction(input) {
  const downloadedVersion = normalizeAppUpdateVersion(input?.downloadedVersion)
  const targetVersion = normalizeAppUpdateVersion(input?.targetVersion)

  if (!downloadedVersion) {
    return { type: 'idle', version: null }
  }

  if (!targetVersion || targetVersion === downloadedVersion) {
    return { type: 'keep', version: downloadedVersion }
  }

  return { type: 'refresh', version: targetVersion }
}
