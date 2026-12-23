import path from 'node:path'

import {
  WORKFLOW_DELETE_KEEP_FILES_SYSTEM_PROMPT,
  WORKFLOW_DELETE_FILES_SYSTEM_PROMPT,
  buildWorkflowDeleteFilesPrompt,
  buildWorkflowDeleteKeepFilesPrompt,
} from './prompts/workflow-delete-files-prompts.mjs'

export { buildWorkflowDeleteFilesPrompt, buildWorkflowDeleteKeepFilesPrompt }

const WORKFLOW_DELETE_FILE_SCAN_TIMEOUT_MS = 20_000
const WORKFLOW_DELETE_FILE_SCAN_THINKING_CONFIG = {
  thinkingLevel: 'MEDIUM',
}
const MAX_REASON_CHARS = 180

const CONFIDENCE_RANK = {
  low: 0,
  medium: 1,
  high: 2,
}

const MAX_EVIDENCE_JSON_STRING_CHARS = 2_000_000
const ASSISTANT_CREATION_CONTEXT_CHARS = 140
const ASSISTANT_CREATION_VERB_PATTERN =
  /\b(created|wrote|written|saved|generated|exported|made|produced)\b/i
const ASSISTANT_NEGATED_CREATION_PATTERN =
  /\b(not|never|did not|didn't|was not|wasn't|is not|isn't)\b.{0,40}\b(created|wrote|written|saved|generated|exported|made|produced)\b/i
const CREATE_FILE_TOOL_NAMES = new Set([
  'write_table',
  'write_pdf_from_html',
  'render_html_css_pages',
  'generate_graphic_with_gpt_image',
  'write_file',
  'create_file',
])

const WORKFLOW_DELETE_FILES_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    files: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          relativePath: { type: 'string' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          reason: { type: 'string' },
        },
        required: ['relativePath'],
        propertyOrdering: ['relativePath', 'confidence', 'reason'],
      },
    },
  },
  required: ['files'],
  propertyOrdering: ['files'],
}

const WORKFLOW_DELETE_KEEP_FILES_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    keepFiles: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          relativePath: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['relativePath', 'reason'],
        propertyOrdering: ['relativePath', 'reason'],
      },
    },
  },
  required: ['keepFiles'],
  propertyOrdering: ['keepFiles'],
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function truncateText(value, maxLength) {
  const text =
    typeof value === 'string'
      ? value
      : value === undefined || value === null
        ? ''
        : (JSON.stringify(value) ?? String(value))

  if (text.length <= maxLength) {
    return text
  }

  const omitted = text.length - maxLength
  return `${text.slice(0, maxLength)}\n[truncated ${omitted} characters]`
}

function stripCodeFences(rawText) {
  const text = typeof rawText === 'string' ? rawText.trim() : ''
  const fenceMatch = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return fenceMatch ? fenceMatch[1].trim() : text
}

export function parseWorkflowDeleteFilesResponse(rawText) {
  const stripped = stripCodeFences(rawText)
  if (!stripped) {
    return { files: [] }
  }

  try {
    const parsed = JSON.parse(stripped)
    return isRecord(parsed) ? parsed : { files: [] }
  } catch {
    const objectMatch = stripped.match(/\{[\s\S]*\}/)
    if (!objectMatch) {
      return { files: [] }
    }

    try {
      const parsed = JSON.parse(objectMatch[0])
      return isRecord(parsed) ? parsed : { files: [] }
    } catch {
      return { files: [] }
    }
  }
}

export function parseWorkflowDeleteKeepFilesResponse(rawText) {
  const stripped = stripCodeFences(rawText)
  if (!stripped) {
    return { keepFiles: [] }
  }

  try {
    const parsed = JSON.parse(stripped)
    return isRecord(parsed) ? parsed : { keepFiles: [] }
  } catch {
    const objectMatch = stripped.match(/\{[\s\S]*\}/)
    if (!objectMatch) {
      return { keepFiles: [] }
    }

    try {
      const parsed = JSON.parse(objectMatch[0])
      return isRecord(parsed) ? parsed : { keepFiles: [] }
    } catch {
      return { keepFiles: [] }
    }
  }
}

function normalizeWorkspaceRelativePath(value) {
  let relativePath = typeof value === 'string' ? value.trim().replace(/\\/g, '/') : ''
  while (relativePath.startsWith('./')) {
    relativePath = relativePath.slice(2)
  }

  if (
    !relativePath ||
    relativePath.startsWith('/') ||
    relativePath === '.' ||
    relativePath === '..' ||
    relativePath.startsWith('../') ||
    relativePath.includes('/../')
  ) {
    return ''
  }

  return relativePath
}

function isPathInside(parentPath, childPath) {
  const relative = path.relative(parentPath, childPath)
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}

function normalizeEvidenceRelativePath(value, workspaceRoots) {
  const rawPath = typeof value === 'string' ? value.trim() : ''
  if (!rawPath) {
    return ''
  }

  if (path.isAbsolute(rawPath)) {
    for (const workspaceRoot of workspaceRoots) {
      if (typeof workspaceRoot !== 'string' || !workspaceRoot.trim()) {
        continue
      }

      if (!isPathInside(workspaceRoot, rawPath)) {
        continue
      }

      return normalizeWorkspaceRelativePath(path.relative(workspaceRoot, rawPath))
    }

    return ''
  }

  return normalizeWorkspaceRelativePath(rawPath)
}

function getRecordPath(record, pathParts) {
  let current = record
  for (const part of pathParts) {
    if (!isRecord(current)) {
      return undefined
    }
    current = current[part]
  }
  return current
}

function addCreatedFileEvidence(
  evidenceByPath,
  workspaceFileMap,
  workspaceRoots,
  rawPath,
  reason,
) {
  if (Array.isArray(rawPath)) {
    for (const pathValue of rawPath) {
      addCreatedFileEvidence(
        evidenceByPath,
        workspaceFileMap,
        workspaceRoots,
        pathValue,
        reason,
      )
    }
    return
  }

  const relativePath = normalizeEvidenceRelativePath(rawPath, workspaceRoots)
  if (!relativePath || !workspaceFileMap.has(relativePath)) {
    return
  }

  const existing = evidenceByPath.get(relativePath) ?? []
  existing.push(reason)
  evidenceByPath.set(relativePath, existing)
}

function tryParseJsonString(value) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (
    !text ||
    text.length > MAX_EVIDENCE_JSON_STRING_CHARS ||
    (!text.startsWith('{') && !text.startsWith('['))
  ) {
    return null
  }

  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function collectWorkspaceRoots(turns) {
  const roots = []

  for (const turn of Array.isArray(turns) ? turns : []) {
    for (const event of Array.isArray(turn?.events) ? turn.events : []) {
      if (
        isRecord(event) &&
        event.type === 'session.started' &&
        typeof event.projectPath === 'string' &&
        event.projectPath.trim()
      ) {
        roots.push(event.projectPath.trim())
      }
    }
  }

  return Array.from(new Set(roots)).sort((left, right) => right.length - left.length)
}

function collectCreatedPathsFromDiff(diff, context) {
  const text = typeof diff === 'string' ? diff : ''
  if (!text) {
    return
  }

  let pendingPath = ''
  let isNewFile = false

  for (const line of text.split('\n')) {
    const addFileMatch = line.match(/^\*\*\* Add File:\s+(.+)$/)
    if (addFileMatch) {
      addCreatedFileEvidence(
        context.evidenceByPath,
        context.workspaceFileMap,
        context.workspaceRoots,
        addFileMatch[1],
        'create-file patch in workflow transcript',
      )
      continue
    }

    const diffMatch = line.match(/^diff --git a\/(.+) b\/(.+)$/)
    if (diffMatch) {
      pendingPath = diffMatch[2]
      isNewFile = false
      continue
    }

    if (line.startsWith('new file mode') || line === '--- /dev/null') {
      isNewFile = true
      continue
    }

    const newPathMatch = line.match(/^\+\+\+ b\/(.+)$/)
    if (newPathMatch && isNewFile) {
      addCreatedFileEvidence(
        context.evidenceByPath,
        context.workspaceFileMap,
        context.workspaceRoots,
        newPathMatch[1] || pendingPath,
        'new-file diff in workflow transcript',
      )
      pendingPath = ''
      isNewFile = false
    }
  }
}

function assistantTextExplicitlyReportsCreation(text, relativePath) {
  let pathIndex = text.indexOf(relativePath)
  while (pathIndex >= 0) {
    const contextStart = Math.max(0, pathIndex - ASSISTANT_CREATION_CONTEXT_CHARS)
    const contextEnd = Math.min(
      text.length,
      pathIndex + relativePath.length + ASSISTANT_CREATION_CONTEXT_CHARS,
    )
    const context = text.slice(contextStart, contextEnd)

    if (
      ASSISTANT_CREATION_VERB_PATTERN.test(context) &&
      !ASSISTANT_NEGATED_CREATION_PATTERN.test(context)
    ) {
      return true
    }

    pathIndex = text.indexOf(relativePath, pathIndex + relativePath.length)
  }

  return false
}

function collectCreatedPathsFromAssistantText(text, context) {
  if (typeof text !== 'string' || !text.trim()) {
    return
  }

  for (const relativePath of context.workspaceFileMap.keys()) {
    if (!text.includes(relativePath)) {
      continue
    }

    if (!assistantTextExplicitlyReportsCreation(text, relativePath)) {
      continue
    }

    addCreatedFileEvidence(
      context.evidenceByPath,
      context.workspaceFileMap,
      context.workspaceRoots,
      relativePath,
      'assistant message explicitly reported writing this path',
    )
  }
}

function collectCreatedPathsFromPatchTool(item, context) {
  const operation = isRecord(item.arguments?.operation)
    ? item.arguments.operation
    : item.arguments
  if (!isRecord(operation) || operation.type !== 'create_file') {
    return
  }

  addCreatedFileEvidence(
    context.evidenceByPath,
    context.workspaceFileMap,
    context.workspaceRoots,
    operation.path,
    'create-file patch tool call in workflow transcript',
  )
}

function collectCreatedPathsFromWriteTool(item, context) {
  const toolName = typeof item.tool === 'string' ? item.tool : ''
  if (toolName === 'apply_patch') {
    collectCreatedPathsFromPatchTool(item, context)
    return
  }

  if (!CREATE_FILE_TOOL_NAMES.has(toolName)) {
    return
  }

  let pathFields = [
    ['arguments', 'path'],
    ['result', 'structured_content', 'path'],
    ['result', 'structuredContent', 'path'],
  ]
  if (toolName === 'write_pdf_from_html' || toolName === 'generate_graphic_with_gpt_image') {
    pathFields = [
      ['arguments', 'outputPath'],
      ['result', 'structured_content', 'path'],
      ['result', 'structuredContent', 'path'],
      ['result', 'structured_content', 'outputPath'],
      ['result', 'structuredContent', 'outputPath'],
      ['result', 'structured_content', 'rendererPath'],
      ['result', 'structuredContent', 'rendererPath'],
    ]
  } else if (toolName === 'render_html_css_pages') {
    pathFields = [
      ['result', 'structured_content', 'files'],
      ['result', 'structuredContent', 'files'],
      ['result', 'structured_content', 'sourceFiles'],
      ['result', 'structuredContent', 'sourceFiles'],
    ]
  }

  for (const pathField of pathFields) {
    const rawPath = getRecordPath(item, pathField)
    addCreatedFileEvidence(
      context.evidenceByPath,
      context.workspaceFileMap,
      context.workspaceRoots,
      rawPath,
      `${toolName} tool call in workflow transcript`,
    )
  }
}

function collectCreatedPathsFromCodexItem(item, context) {
  if (!isRecord(item)) {
    return
  }

  if (item.type === 'file_change' && Array.isArray(item.changes)) {
    for (const change of item.changes) {
      if (!isRecord(change) || change.kind !== 'add') {
        continue
      }

      addCreatedFileEvidence(
        context.evidenceByPath,
        context.workspaceFileMap,
        context.workspaceRoots,
        change.path,
        'file-add event in workflow transcript',
      )
    }
    return
  }

  if (item.type === 'mcp_tool_call') {
    collectCreatedPathsFromWriteTool(item, context)
    return
  }

  if (item.type === 'agent_message') {
    collectCreatedPathsFromAssistantText(item.text, context)
  }
}

function collectCreatedPathsFromObject(value, context) {
  if (!isRecord(value)) {
    return
  }

  if (value.type === 'workspace.diff') {
    collectCreatedPathsFromDiff(value.diff, context)
  }

  collectCreatedPathsFromCodexItem(value, context)
}

function walkEvidenceValue(value, context, seen = new Set(), depth = 0) {
  if (depth > 8 || value === undefined || value === null) {
    return
  }

  if (typeof value === 'string') {
    const parsed = tryParseJsonString(value)
    if (parsed !== null) {
      walkEvidenceValue(parsed, context, seen, depth + 1)
    }
    return
  }

  if (typeof value !== 'object') {
    return
  }

  if (seen.has(value)) {
    return
  }
  seen.add(value)

  if (Array.isArray(value)) {
    for (const entry of value) {
      walkEvidenceValue(entry, context, seen, depth + 1)
    }
    return
  }

  collectCreatedPathsFromObject(value, context)

  for (const nestedValue of Object.values(value)) {
    walkEvidenceValue(nestedValue, context, seen, depth + 1)
  }
}

function collectWorkflowCreatedFileEvidence(turns, workspaceFiles) {
  const workspaceFileMap = normalizeWorkspaceFileMap(workspaceFiles)
  const context = {
    evidenceByPath: new Map(),
    workspaceFileMap,
    workspaceRoots: collectWorkspaceRoots(turns),
  }

  for (const turn of Array.isArray(turns) ? turns : []) {
    for (const event of Array.isArray(turn?.events) ? turn.events : []) {
      walkEvidenceValue(event, context)
    }
  }

  return context.evidenceByPath
}

function normalizeConfidence(value) {
  return value === 'high' || value === 'medium' || value === 'low'
    ? value
    : 'medium'
}

function normalizeReason(value) {
  const reason = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
  if (!reason) {
    return 'Identified from the workflow transcript.'
  }
  return truncateText(reason, MAX_REASON_CHARS)
}

function extractResponseFiles(value) {
  if (Array.isArray(value)) {
    return value
  }

  if (isRecord(value) && Array.isArray(value.files)) {
    return value.files
  }

  return []
}

function extractResponseKeepFiles(value) {
  if (Array.isArray(value)) {
    return value
  }

  if (isRecord(value) && Array.isArray(value.keepFiles)) {
    return value.keepFiles
  }

  return []
}

function normalizeWorkspaceFileMap(workspaceFiles) {
  const entriesByPath = new Map()

  for (const entry of Array.isArray(workspaceFiles) ? workspaceFiles : []) {
    if (!isRecord(entry) || entry.type !== 'file') {
      continue
    }

    const relativePath = normalizeWorkspaceRelativePath(entry.relativePath)
    if (!relativePath || entriesByPath.has(relativePath)) {
      continue
    }

    entriesByPath.set(relativePath, entry)
  }

  return entriesByPath
}

function normalizeCandidateFileMap(candidateFiles) {
  const entriesByPath = new Map()

  for (const entry of Array.isArray(candidateFiles) ? candidateFiles : []) {
    if (!isRecord(entry)) {
      continue
    }

    const relativePath = normalizeWorkspaceRelativePath(entry.relativePath)
    if (!relativePath || entriesByPath.has(relativePath)) {
      continue
    }

    entriesByPath.set(relativePath, entry)
  }

  return entriesByPath
}

export function validateWorkflowDeleteFilesResult(result, workspaceFiles, options = {}) {
  const workspaceFileMap = normalizeWorkspaceFileMap(workspaceFiles)
  const requiresCreationEvidence =
    options.createdFileEvidenceByPath instanceof Map || Array.isArray(options.turns)
  const createdFileEvidenceByPath =
    options.createdFileEvidenceByPath instanceof Map
      ? options.createdFileEvidenceByPath
      : Array.isArray(options.turns)
        ? collectWorkflowCreatedFileEvidence(options.turns, workspaceFiles)
        : new Map()
  const mergedByPath = new Map()

  for (const file of extractResponseFiles(result)) {
    if (!isRecord(file)) {
      continue
    }

    const relativePath = normalizeWorkspaceRelativePath(file.relativePath)
    if (!relativePath || !workspaceFileMap.has(relativePath)) {
      continue
    }

    if (requiresCreationEvidence && !createdFileEvidenceByPath.has(relativePath)) {
      continue
    }

    const candidate = {
      relativePath,
      confidence: normalizeConfidence(file.confidence),
      reason: normalizeReason(file.reason),
    }
    const existing = mergedByPath.get(relativePath)
    if (
      !existing ||
      CONFIDENCE_RANK[candidate.confidence] > CONFIDENCE_RANK[existing.confidence]
    ) {
      mergedByPath.set(relativePath, candidate)
    }
  }

  return Array.from(mergedByPath.values())
}

export function validateWorkflowDeleteKeepFilesResult(result, candidateFiles) {
  const candidateFileMap = normalizeCandidateFileMap(candidateFiles)
  const keepFiles = []
  const seenPaths = new Set()

  for (const file of extractResponseKeepFiles(result)) {
    if (!isRecord(file)) {
      continue
    }

    const relativePath = normalizeWorkspaceRelativePath(file.relativePath)
    if (!relativePath || !candidateFileMap.has(relativePath) || seenPaths.has(relativePath)) {
      continue
    }

    seenPaths.add(relativePath)
    keepFiles.push({
      relativePath,
      reason: normalizeReason(file.reason),
    })
  }

  return keepFiles
}

export async function identifyWorkflowDeleteFiles(input = {}) {
  const workspaceFiles = Array.isArray(input.workspaceFiles) ? input.workspaceFiles : []
  const turns = Array.isArray(input.turns) ? input.turns : []
  const label = typeof input.label === 'string' ? input.label.trim() : ''
  const createdFileEvidenceByPath = collectWorkflowCreatedFileEvidence(
    turns,
    workspaceFiles,
  )

  if (normalizeWorkspaceFileMap(workspaceFiles).size === 0) {
    return {
      source: 'ai',
      files: [],
      model: null,
      requestId: null,
    }
  }

  if (createdFileEvidenceByPath.size === 0) {
    return {
      source: 'ai',
      files: [],
      model: null,
      requestId: null,
    }
  }

  try {
    const { logWorkflowLlmEvent, requestLoggedSuggestion } = await import(
      './workflow-llm-logging.mjs'
    )
    const { requestId, assistantText, response } = await requestLoggedSuggestion({
      scope: 'workflow.delete-files',
      system: WORKFLOW_DELETE_FILES_SYSTEM_PROMPT,
      user: buildWorkflowDeleteFilesPrompt({ label, turns, workspaceFiles }),
      maxTokens: 1600,
      jsonMode: true,
      responseSchema: WORKFLOW_DELETE_FILES_RESPONSE_SCHEMA,
      thinkingConfig: WORKFLOW_DELETE_FILE_SCAN_THINKING_CONFIG,
      timeoutMs: WORKFLOW_DELETE_FILE_SCAN_TIMEOUT_MS,
      metadata: {
        workflowLabel: label,
        turnCount: turns.length,
        workspaceFileCount: normalizeWorkspaceFileMap(workspaceFiles).size,
      },
    })

    const parsedJson = parseWorkflowDeleteFilesResponse(assistantText)
    const files = validateWorkflowDeleteFilesResult(parsedJson, workspaceFiles, {
      createdFileEvidenceByPath,
    })

    logWorkflowLlmEvent('llm.parsed', {
      requestId,
      scope: 'workflow.delete-files',
      output: {
        parsedJson,
        files,
      },
    })

    return {
      source: 'ai',
      files,
      model: response?.model ?? null,
      requestId,
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unable to identify workflow files.'
    console.warn('[workflow-delete-files] AI scan failed.', {
      workflowLabel: label,
      message,
    })

    return {
      source: 'fallback',
      files: [],
      model: null,
      requestId: null,
      error: message,
    }
  }
}

export async function recommendWorkflowDeleteKeptFiles(input = {}) {
  const candidateFiles = Array.isArray(input.candidateFiles) ? input.candidateFiles : []
  const turns = Array.isArray(input.turns) ? input.turns : []
  const label = typeof input.label === 'string' ? input.label.trim() : ''

  if (normalizeCandidateFileMap(candidateFiles).size === 0) {
    return {
      source: 'ai',
      keepFiles: [],
      model: null,
      requestId: null,
    }
  }

  const { logWorkflowLlmEvent, requestLoggedSuggestion } = await import(
    './workflow-llm-logging.mjs'
  )
  const { requestId, assistantText, response } = await requestLoggedSuggestion({
    scope: 'workflow.delete-files.keep',
    system: WORKFLOW_DELETE_KEEP_FILES_SYSTEM_PROMPT,
    user: buildWorkflowDeleteKeepFilesPrompt({
      label,
      turns,
      workspaceMemory: input.workspaceMemory,
      candidateFiles,
    }),
    maxTokens: 1600,
    jsonMode: true,
    responseSchema: WORKFLOW_DELETE_KEEP_FILES_RESPONSE_SCHEMA,
    thinkingConfig: WORKFLOW_DELETE_FILE_SCAN_THINKING_CONFIG,
    timeoutMs: WORKFLOW_DELETE_FILE_SCAN_TIMEOUT_MS,
    metadata: {
      workflowLabel: label,
      turnCount: turns.length,
      candidateFileCount: normalizeCandidateFileMap(candidateFiles).size,
      hasWorkspaceMemory: Boolean(input.workspaceMemory),
    },
  })

  const parsedJson = parseWorkflowDeleteKeepFilesResponse(assistantText)
  const keepFiles = validateWorkflowDeleteKeepFilesResult(parsedJson, candidateFiles)

  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'workflow.delete-files.keep',
    output: {
      parsedJson,
      keepFiles,
    },
  })

  return {
    source: 'ai',
    keepFiles,
    model: response?.model ?? null,
    requestId,
  }
}
