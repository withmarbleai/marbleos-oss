import { requestLoggedSuggestion } from './workflow-llm-logging.mjs'
import {
  FILE_ACTION_SUGGESTIONS_SYSTEM_PROMPT as SYSTEM_PROMPT,
  buildFallbackFileActionSuggestions,
} from './prompts/file-action-suggestions-prompts.mjs'

const MAX_PREVIEW_CHARS = 6000
const DEBUG_FILE_ACTIONS = process.env.MARBLE_DEBUG_FILE_ACTIONS === '1'
const FILE_ACTION_SUGGESTIONS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    suggestions: {
      type: 'array',
      maxItems: 2,
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          prompt: { type: 'string' },
        },
        required: ['label', 'prompt'],
        propertyOrdering: ['label', 'prompt'],
      },
    },
  },
  required: ['suggestions'],
  propertyOrdering: ['suggestions'],
}

function toRelativePath(filePath) {
  if (!filePath) {
    return './'
  }

  if (filePath.startsWith('/workspace/')) {
    return filePath.replace(/^\/workspace\//, './')
  }

  if (filePath.startsWith('./')) {
    return filePath
  }

  if (filePath.startsWith('/')) {
    return filePath
  }

  return `./${filePath}`
}

function truncatePreview(content) {
  if (!content) {
    return ''
  }

  return content.slice(0, MAX_PREVIEW_CHARS)
}

function getExtension(filePath) {
  const lastSegment = filePath.split('/').pop() ?? ''
  const dotIndex = lastSegment.lastIndexOf('.')

  if (dotIndex === -1) {
    return ''
  }

  return lastSegment.slice(dotIndex + 1).toLowerCase()
}

function getFileKind(filePath, mimeType) {
  const extension = getExtension(filePath)

  if (
    mimeType === 'text/csv' ||
    mimeType === 'text/tab-separated-values' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    mimeType === 'application/vnd.ms-excel' ||
    ['csv', 'tsv', 'xlsx', 'xls'].includes(extension)
  ) {
    return 'csv'
  }

  if (mimeType === 'application/pdf' || extension === 'pdf') {
    return 'pdf'
  }

  if (
    mimeType?.startsWith('image/') ||
    ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(extension)
  ) {
    return 'image'
  }

  if (
    mimeType?.startsWith('text/') ||
    [
      'c',
      'cc',
      'cpp',
      'css',
      'diff',
      'go',
      'html',
      'java',
      'js',
      'json',
      'jsx',
      'md',
      'markdown',
      'mjs',
      'mkd',
      'patch',
      'py',
      'rb',
      'rs',
      'sh',
      'sql',
      'toml',
      'ts',
      'tsx',
      'txt',
      'xml',
      'yaml',
      'yml',
    ].includes(extension)
  ) {
    if (['md', 'markdown', 'mkd'].includes(extension) || mimeType === 'text/markdown') {
      return 'markdown'
    }

    if (
      ['c', 'cc', 'cpp', 'css', 'diff', 'go', 'html', 'java', 'js', 'jsx', 'mjs', 'patch', 'py', 'rb', 'rs', 'sh', 'sql', 'ts', 'tsx'].includes(
        extension,
      )
    ) {
      return 'code'
    }

    if (['md', 'txt'].includes(extension)) {
      return 'document'
    }
  }

  return 'generic'
}

function extractCsvHeaders(content) {
  if (!content) {
    return []
  }

  const firstLine = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean)

  if (!firstLine) {
    return []
  }

  const delimiter = firstLine.includes('\t') ? '\t' : ','

  return firstLine
    .split(delimiter)
    .map((value) => value.trim().replace(/^"|"$/g, ''))
    .filter(Boolean)
    .slice(0, 8)
}

function sanitizeSuggestions(value) {
  if (!value || typeof value !== 'object' || !('suggestions' in value)) {
    return []
  }

  const suggestions = value.suggestions
  if (!Array.isArray(suggestions)) {
    return []
  }

  return suggestions
    .map((item) => {
      if (!item || typeof item !== 'object') {
        return null
      }

      const label = typeof item.label === 'string' ? item.label.trim() : ''
      const prompt = typeof item.prompt === 'string' ? item.prompt.trim() : ''

      if (!label || !prompt) {
        return null
      }

      return {
        label: label.split(/\s+/).slice(0, 4).join(' '),
        prompt,
      }
    })
    .filter(Boolean)
    .slice(0, 2)
}

function extractJsonObject(rawText) {
  try {
    return JSON.parse(rawText)
  } catch {
    const match = rawText.match(/\{[\s\S]*\}/)
    if (!match) {
      return null
    }

    try {
      return JSON.parse(match[0])
    } catch {
      return null
    }
  }
}

async function requestSuggestions(input) {
  const preview = truncatePreview(input.content)
  const fileKind = getFileKind(input.path, input.mimeType)
  const secondaryPreview = truncatePreview(input.secondaryContent)
  const secondaryFileKind = input.secondaryPath
    ? getFileKind(input.secondaryPath, input.secondaryMimeType)
    : ''
  const lines = [
    `Primary path: ${toRelativePath(input.path)}`,
    `Primary kind: ${fileKind}`,
    `Primary mime type: ${input.mimeType || 'unknown'}`,
    `Primary binary: ${input.isBinary ? 'yes' : 'no'}`,
    `Primary size: ${typeof input.size === 'number' ? input.size : 'unknown'}`,
  ]

  if (input.secondaryPath) {
    lines.push(
      `Secondary path: ${toRelativePath(input.secondaryPath)}`,
      `Secondary kind: ${secondaryFileKind}`,
      `Secondary mime type: ${input.secondaryMimeType || 'unknown'}`,
      `Secondary binary: ${input.secondaryIsBinary ? 'yes' : 'no'}`,
      `Secondary size: ${typeof input.secondarySize === 'number' ? input.secondarySize : 'unknown'}`,
    )
  }

  if (input.lastAction) {
    lines.push(`Last action: ${input.lastAction}`)
  }

  if (input.selectionContext) {
    lines.push(`Selection: ${input.selectionContext}`)
  }

  lines.push('', 'Primary preview:', preview || '[No readable preview available]')

  if (input.secondaryPath) {
    lines.push('', 'Secondary preview:', secondaryPreview || '[No readable preview available]')
  }

  const user = lines.join('\n')
  const { assistantText } = await requestLoggedSuggestion({
    scope: 'file.actions',
    system: SYSTEM_PROMPT,
    user,
    maxTokens: 500,
    responseSchema: FILE_ACTION_SUGGESTIONS_RESPONSE_SCHEMA,
    metadata: {
      primaryPath: toRelativePath(input.path),
      secondaryPath: input.secondaryPath
        ? toRelativePath(input.secondaryPath)
        : null,
      primaryMimeType: input.mimeType || null,
      secondaryMimeType: input.secondaryMimeType || null,
      primaryBinary: Boolean(input.isBinary),
      secondaryBinary: Boolean(input.secondaryIsBinary),
    },
  })
  const parsedJson = extractJsonObject(assistantText)
  return sanitizeSuggestions(parsedJson)
}

function buildFallbackSuggestions(input) {
  const fileKind = getFileKind(input.path, input.mimeType)
  const rel = toRelativePath(input.path)
  const secondaryRel = input.secondaryPath ? toRelativePath(input.secondaryPath) : ''
  const secondaryFileKind = input.secondaryPath
    ? getFileKind(input.secondaryPath, input.secondaryMimeType)
    : ''
  const headers = extractCsvHeaders(input.content)
  return buildFallbackFileActionSuggestions({
    fileKind,
    rel,
    secondaryRel,
    secondaryFileKind,
    headers,
    selectionContext: input.selectionContext,
    lastAction: input.lastAction,
  })
}

export async function generateFileActionSuggestions(input) {
  try {
    const suggestions = await requestSuggestions(input)

    if (suggestions && suggestions.length > 0) {
      return {
        source: 'ai',
        suggestions,
      }
    }
  } catch (error) {
    if (DEBUG_FILE_ACTIONS) {
      console.log('[file-actions] ai-error', {
        path: input.path,
        message: error instanceof Error ? error.message : String(error),
      })
    }

    // Keep the UI responsive even if the remote suggestion call fails.
  }

  return {
    source: 'fallback',
    suggestions: buildFallbackSuggestions(input),
  }
}
