export const MARBLE_OUTPUT_DIRECTORY = 'marble-output'
export const TASK_OUTPUT_TMP_DIRECTORY = '.tmp'

const TASK_OUTPUT_FOLDER_MAX_LENGTH = 64

function normalizePathSegment(value) {
  return typeof value === 'string' ? value.trim() : ''
}

export function normalizeTaskOutputFolderName(value) {
  const normalized = normalizePathSegment(value)
    .replace(/\.[a-z0-9]{1,8}$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, TASK_OUTPUT_FOLDER_MAX_LENGTH)
    .replace(/-+$/g, '')

  return normalized
}

export function buildTaskOutputFolderName(input = {}) {
  return (
    normalizeTaskOutputFolderName(input.outputFolderName) ||
    normalizeTaskOutputFolderName(input.label) ||
    normalizeTaskOutputFolderName(input.prompt) ||
    normalizeTaskOutputFolderName(input.id) ||
    'task-output'
  )
}

export function buildTaskOutputDirectoryRelativePath(input = {}) {
  return `${MARBLE_OUTPUT_DIRECTORY}/${buildTaskOutputFolderName(input)}`
}

export function normalizeTaskOutputDirectoryRelativePath(value) {
  const path = normalizePathSegment(value).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  if (!path) {
    return ''
  }

  const parts = path.split('/').filter(Boolean)
  if (parts.length < 2 || parts[0] !== MARBLE_OUTPUT_DIRECTORY) {
    return ''
  }

  const folderName = normalizeTaskOutputFolderName(parts[1])
  return folderName ? `${MARBLE_OUTPUT_DIRECTORY}/${folderName}` : ''
}

export function getWorkspacePathParent(relativePath) {
  const normalized = normalizePathSegment(relativePath).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  if (!normalized || !normalized.includes('/')) {
    return ''
  }

  return normalized.slice(0, normalized.lastIndexOf('/'))
}

export function isDirectMarbleOutputChildPath(relativePath) {
  const normalized = normalizePathSegment(relativePath).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  const parts = normalized.split('/').filter(Boolean)
  return parts.length === 2 && parts[0] === MARBLE_OUTPUT_DIRECTORY
}

export function isDirectTaskOutputFilePath(relativePath) {
  const normalized = normalizePathSegment(relativePath).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  const parts = normalized.split('/').filter(Boolean)
  return (
    parts.length === 3 &&
    parts[0] === MARBLE_OUTPUT_DIRECTORY &&
    parts[2] !== TASK_OUTPUT_TMP_DIRECTORY
  )
}

export function isTaskOutputNestedPath(relativePath) {
  const normalized = normalizePathSegment(relativePath).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  const parts = normalized.split('/').filter(Boolean)
  return parts.length >= 3 && parts[0] === MARBLE_OUTPUT_DIRECTORY
}

export function isPathInsideTaskOutputDirectory(relativePath, outputDirectoryRelativePath) {
  const normalizedPath = normalizePathSegment(relativePath).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  const normalizedDirectory = normalizeTaskOutputDirectoryRelativePath(outputDirectoryRelativePath)
  return (
    Boolean(normalizedPath && normalizedDirectory) &&
    (normalizedPath === normalizedDirectory || normalizedPath.startsWith(`${normalizedDirectory}/`))
  )
}

export function buildTaskTmpDirectoryRelativePath(outputDirectoryRelativePath) {
  const normalizedDirectory = normalizeTaskOutputDirectoryRelativePath(
    outputDirectoryRelativePath,
  )
  return normalizedDirectory
    ? `${normalizedDirectory}/${TASK_OUTPUT_TMP_DIRECTORY}`
    : ''
}

export function isPathInsideTaskTmpDirectory(relativePath, outputDirectoryRelativePath) {
  const normalizedPath = normalizePathSegment(relativePath).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  const normalizedTmpDirectory = buildTaskTmpDirectoryRelativePath(
    outputDirectoryRelativePath,
  )
  return (
    Boolean(normalizedPath && normalizedTmpDirectory) &&
    (normalizedPath === normalizedTmpDirectory ||
      normalizedPath.startsWith(`${normalizedTmpDirectory}/`))
  )
}

export function isPathInsideAnyTaskTmpDirectory(relativePath) {
  const normalized = normalizePathSegment(relativePath).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  const parts = normalized.split('/').filter(Boolean)
  return (
    parts.length >= 3 &&
    parts[0] === MARBLE_OUTPUT_DIRECTORY &&
    parts[2] === TASK_OUTPUT_TMP_DIRECTORY
  )
}

export function getVisibleMarbleOutputPath(relativePath) {
  const normalized = normalizePathSegment(relativePath).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  const parts = normalized.split('/').filter(Boolean)
  if (parts.length < 3 || parts[0] !== MARBLE_OUTPUT_DIRECTORY) {
    return normalized
  }

  return [MARBLE_OUTPUT_DIRECTORY, ...parts.slice(2)].join('/')
}
