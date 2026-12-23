import path from 'node:path'

export function resolveUserDataPathOverride(value) {
  const trimmedValue = typeof value === 'string' ? value.trim() : ''
  return trimmedValue ? path.resolve(trimmedValue) : null
}

export function resolveDevelopmentUserDataPath({ appDataPath }) {
  return path.join(appDataPath, 'MarbleOS OSS Dev')
}
