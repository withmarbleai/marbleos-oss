export const ARTIFACT_REVISIONS_DIRECTORY = '.marble-revisions'

function normalizeWorkspacePath(value) {
  return typeof value === 'string'
    ? value.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    : ''
}

export function isArtifactRevisionPath(relativePath) {
  const normalized = normalizeWorkspacePath(relativePath)
  if (!normalized) {
    return false
  }

  return normalized.split('/').includes(ARTIFACT_REVISIONS_DIRECTORY)
}
