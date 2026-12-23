import {
  readMcpStructuredContent,
  readMcpToolResultObject,
} from '../shared/mcp-tool-result.js'

export const SHOW_FILE_TOOL_NAME = 'show_file'
export const SHOW_FILE_ARTIFACT_GROUP_ID = '__show_file'
export const SHOW_FILE_ARTIFACT_LABEL = 'File'

function isRecord(value) {
  return typeof value === 'object' && value !== null
}

function isAbsoluteFilesystemPath(value) {
  return /^\/(?!\/)/.test(value) || /^[A-Za-z]:[\\/]/.test(value)
}

function normalizeFilesystemPath(value) {
  return value.replace(/\\/g, '/').replace(/\/+$/, '')
}

function isWindowsPath(value) {
  return /^[A-Za-z]:[\\/]/.test(value)
}

function normalizeWorkspacePath(value) {
  const parts = value.replace(/\\/g, '/').split('/')
  const normalized = []

  for (const part of parts) {
    if (!part || part === '.') {
      continue
    }

    if (part === '..') {
      if (normalized.length === 0) {
        return null
      }
      normalized.pop()
      continue
    }

    normalized.push(part)
  }

  return normalized.length > 0 ? normalized.join('/') : null
}

export function normalizeShowFileRelativePath(rawPath, workspaceRoot = '') {
  const trimmed = typeof rawPath === 'string' ? rawPath.trim() : ''
  if (!trimmed || trimmed.includes('\0')) {
    return null
  }

  if (isAbsoluteFilesystemPath(trimmed)) {
    const root = typeof workspaceRoot === 'string' ? workspaceRoot.trim() : ''
    if (!root) {
      return null
    }

    const normalizedRoot = normalizeFilesystemPath(root)
    const normalizedTarget = normalizeFilesystemPath(trimmed)
    const compareRoot = isWindowsPath(normalizedRoot)
      ? normalizedRoot.toLowerCase()
      : normalizedRoot
    const compareTarget = isWindowsPath(normalizedTarget)
      ? normalizedTarget.toLowerCase()
      : normalizedTarget
    const rootPrefix = `${compareRoot}/`

    if (!compareTarget.startsWith(rootPrefix)) {
      return null
    }

    return normalizeWorkspacePath(normalizedTarget.slice(normalizedRoot.length + 1))
  }

  return normalizeWorkspacePath(trimmed.replace(/^\.\//, ''))
}

function readStructuredShowFilePayload(result) {
  if (!result) {
    return null
  }

  const resultObject = readMcpToolResultObject(result)
  if (!resultObject) {
    return null
  }

  const directType = typeof resultObject.type === 'string' ? resultObject.type : ''
  const directPath = typeof resultObject.path === 'string' ? resultObject.path : ''
  if (directType === 'marble.show_file' && directPath) {
    return resultObject
  }

  const structuredContent = readMcpStructuredContent(resultObject)
  const structuredPayload = readStructuredShowFilePayload(structuredContent)
  if (structuredPayload) {
    return structuredPayload
  }

  const content = Array.isArray(resultObject.content) ? resultObject.content : []
  for (const part of content) {
    if (!isRecord(part) || typeof part.text !== 'string') {
      continue
    }
    const textPayload = readStructuredShowFilePayload(part.text)
    if (textPayload) {
      return textPayload
    }
  }

  return null
}

export function extractShowFileArtifactFromToolCall(item, workspaceRoot = '') {
  if (!isRecord(item)) {
    return null
  }

  const tool = typeof item.tool === 'string' ? item.tool : ''
  if (tool !== SHOW_FILE_TOOL_NAME) {
    return null
  }

  const server = typeof item.server === 'string' ? item.server : ''
  if (server && server !== 'marble_tools') {
    return null
  }

  const result = item.result
  if (item.error || item.status === 'failed' || (isRecord(result) && result.isError === true)) {
    return null
  }

  const payload = readStructuredShowFilePayload(result)
  const relativePath = normalizeShowFileRelativePath(payload?.path, workspaceRoot)
  if (!relativePath) {
    return null
  }

  return {
    groupId: SHOW_FILE_ARTIFACT_GROUP_ID,
    label: SHOW_FILE_ARTIFACT_LABEL,
    relativePath,
  }
}

export function extractShowFileArtifactFromParsedEvent(parsed, workspaceRoot = '') {
  if (!isRecord(parsed)) {
    return null
  }

  const execItem = isRecord(parsed.item) ? parsed.item : null
  if (
    parsed.type === 'item.completed' &&
    execItem?.type === 'mcp_tool_call'
  ) {
    return extractShowFileArtifactFromToolCall(execItem, workspaceRoot)
  }

  const appServerItem = isRecord(parsed.params) && isRecord(parsed.params.item)
    ? parsed.params.item
    : null
  if (
    parsed.method === 'item/completed' &&
    appServerItem?.type === 'mcpToolCall'
  ) {
    return extractShowFileArtifactFromToolCall(appServerItem, workspaceRoot)
  }

  return null
}

export function collectShowFileArtifactsFromParsedEvents(parsedEvents, workspaceRoot = '') {
  const artifacts = []
  const seenPaths = new Set()
  const events = Array.isArray(parsedEvents) ? parsedEvents : []

  for (const parsed of events) {
    const artifact = extractShowFileArtifactFromParsedEvent(parsed, workspaceRoot)
    if (!artifact || seenPaths.has(artifact.relativePath)) {
      continue
    }

    seenPaths.add(artifact.relativePath)
    artifacts.push(artifact)
  }

  return artifacts
}
