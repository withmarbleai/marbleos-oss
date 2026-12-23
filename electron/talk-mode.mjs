import {
  logWorkflowLlmEvent,
  requestLoggedSuggestion,
} from './workflow-llm-logging.mjs'
import { buildMemoryContextSection } from './marble-memory-prompt.mjs'
import { buildTalkModeConversationContextSections } from './talk-mode-conversation-context.mjs'
import { extractJsonObject } from './app-workflow-suggestions.mjs'
import {
  TALK_MODE_AMBIENT_UI_RESPONSE_SCHEMA,
  TALK_MODE_AMBIENT_UI_SYSTEM_PROMPT,
  TALK_MODE_BUBBLE_QUESTIONS_RESPONSE_SCHEMA,
  TALK_MODE_BUBBLE_QUESTIONS_SYSTEM_PROMPT,
  TALK_MODE_DIRECT_RUN_METADATA_RESPONSE_SCHEMA,
  TALK_MODE_DIRECT_RUN_METADATA_SYSTEM_PROMPT,
  TALK_MODE_REPLY_SYSTEM_PROMPT,
  TALK_MODE_SAVE_TASK_RESPONSE_SCHEMA,
  TALK_MODE_SAVE_TASK_SYSTEM_PROMPT,
  TALK_MODE_TASK_GROUP_LABEL_RESPONSE_SCHEMA,
  TALK_MODE_TASK_GROUP_LABEL_SYSTEM_PROMPT,
  buildTalkModeWorkspaceContextSections,
  buildTalkModeReplyResponseSchema,
  formatTalkModeDirectRunMetadataUserPrompt,
  formatTalkTaskGroupLabelUserPrompt,
  formatTalkExecutionToolForPrompt,
  formatTalkToolForPrompt,
  talkModeCanAccessHolding,
} from './prompts/talk-mode-prompts.mjs'
import { buildTaskContextGenerationSection } from './prompts/task-context-prompts.mjs'
import { normalizeHallwayDocument } from './hallway/document.mjs'
import {
  formatHallwayCurrentDateForPrompt,
  formatHallwayDocumentForPrompt,
} from './hallway/prompts.mjs'
import { normalizeHallwayPatchResult } from './hallway/reply-result.mjs'
import {
  TALK_REPLY_THINKING_CONFIG,
} from './talk-conversation-model-config.mjs'
import { buildTalkAttachedFileContext } from './talk-file-context.mjs'
import {
  getTalkExecutionToolContextCounts,
  getTalkMcpToolContextCounts,
  normalizeTalkAvailableTools,
  normalizeTalkExecutionTools,
  normalizeTalkSuggestedTools,
} from '../shared/talk-tool-capabilities.js'

export { normalizeTalkAvailableTools } from '../shared/talk-tool-capabilities.js'

const TALK_HISTORY_TURN_LIMIT = 16
const TALK_ACTIVE_CARD_TEXT_LIMIT = 1200
const TALK_ACTIVE_CARD_ARTIFACT_LIMIT = 2
const TALK_ATTACHED_FILE_LIMIT = 8
const TALK_SAVE_TASK_TURN_LIMIT = 8
const TALK_SAVE_TASK_TEXT_LIMIT = 2400

function normalizeTalkTaskTools(value, availableTools) {
  if (!Array.isArray(value)) {
    return []
  }

  const toolsById = new Map(availableTools.map((tool) => [tool.id, tool]))
  const seenIds = new Set()
  const tools = []

  for (const item of value) {
    if (!item || typeof item !== 'object') {
      continue
    }

    const id = typeof item.id === 'string' ? item.id.trim() : ''
    if (!id || seenIds.has(id) || !toolsById.has(id)) {
      continue
    }

    const availableTool = toolsById.get(id)
    seenIds.add(id)
    tools.push({
      id,
      name: availableTool.name,
    })
  }

  return tools
}

function normalizeTalkWorkspaceRelativePath(value) {
  const rawPath = typeof value === 'string' ? value.trim().replaceAll('\\', '/') : ''
  if (!rawPath || rawPath.startsWith('/') || /^[a-zA-Z]:\//.test(rawPath)) {
    return ''
  }

  const segments = rawPath.split('/').filter(Boolean)
  if (
    segments.length === 0 ||
    segments.some((segment) => segment === '.' || segment === '..')
  ) {
    return ''
  }

  return segments.join('/')
}

function getTalkFileNameFromRelativePath(relativePath) {
  const segments = relativePath.split('/').filter(Boolean)
  return segments[segments.length - 1] ?? relativePath
}

function normalizeTalkAttachedFiles(value) {
  if (!Array.isArray(value)) {
    return []
  }

  const seenPaths = new Set()
  const files = []

  for (const item of value) {
    if (!item || typeof item !== 'object') {
      continue
    }

    const relativePath = normalizeTalkWorkspaceRelativePath(item.relativePath)
    if (!relativePath || seenPaths.has(relativePath)) {
      continue
    }

    const fileName =
      typeof item.fileName === 'string' && item.fileName.trim()
        ? item.fileName.trim()
        : getTalkFileNameFromRelativePath(relativePath)
    const mimeType =
      typeof item.mimeType === 'string' && item.mimeType.trim()
        ? item.mimeType.trim().slice(0, 160)
        : ''
    const size =
      typeof item.size === 'number' && Number.isFinite(item.size) && item.size >= 0
        ? Math.floor(item.size)
        : undefined

    seenPaths.add(relativePath)
    files.push({
      fileName,
      relativePath,
      type: item.type === 'directory' ? 'directory' : 'file',
      ...(mimeType ? { mimeType } : {}),
      ...(typeof size === 'number' ? { size } : {}),
    })
  }

  return files
}

function mergeTalkAttachedFiles(...fileLists) {
  const fileByPath = new Map()

  for (const files of fileLists) {
    for (const file of normalizeTalkAttachedFiles(files)) {
      fileByPath.set(file.relativePath, file)
    }
  }

  return Array.from(fileByPath.values())
}

function normalizeTalkAttachedFilesForModel(value, availableAttachedFiles) {
  if (!Array.isArray(value)) {
    return []
  }

  const attachedFileByPath = new Map(
    normalizeTalkAttachedFiles(availableAttachedFiles).map((file) => [
      file.relativePath,
      file,
    ]),
  )
  const seenPaths = new Set()
  const files = []

  for (const item of value) {
    const relativePath =
      item && typeof item === 'object'
        ? normalizeTalkWorkspaceRelativePath(item.relativePath)
        : ''
    if (
      !relativePath ||
      seenPaths.has(relativePath) ||
      !attachedFileByPath.has(relativePath)
    ) {
      continue
    }

    seenPaths.add(relativePath)
    files.push(attachedFileByPath.get(relativePath))
  }

  return files
}

function normalizeTalkImageAttachments(value) {
  if (!Array.isArray(value)) {
    return []
  }

  const seenIds = new Set()
  const attachments = []

  for (const item of value) {
    if (!item || typeof item !== 'object') {
      continue
    }

    const id = typeof item.id === 'string' ? item.id.trim() : ''
    const displayName =
      typeof item.displayName === 'string'
        ? item.displayName.trim().slice(0, 160)
        : ''
    const mimeType =
      typeof item.mimeType === 'string' ? item.mimeType.trim().slice(0, 120) : ''
    const byteSize =
      typeof item.byteSize === 'number' && Number.isFinite(item.byteSize)
        ? Math.max(0, Math.round(item.byteSize))
        : undefined
    const createdAt =
      typeof item.createdAt === 'string' ? item.createdAt.trim().slice(0, 80) : ''

    if (
      !id ||
      !displayName ||
      !mimeType ||
      typeof byteSize !== 'number' ||
      !createdAt ||
      item.source !== 'pasted-chat-image' ||
      seenIds.has(id)
    ) {
      continue
    }

    seenIds.add(id)
    attachments.push({
      id,
      displayName,
      mimeType,
      byteSize,
      createdAt,
      source: 'pasted-chat-image',
    })

    if (attachments.length >= TALK_ATTACHED_FILE_LIMIT) {
      break
    }
  }

  return attachments
}

function formatTalkAttachedFileForPrompt(file, source) {
  return JSON.stringify({
    fileName: file.fileName,
    relativePath: file.relativePath,
    type: file.type ?? 'file',
    ...(file.mimeType ? { mimeType: file.mimeType } : {}),
    ...(typeof file.size === 'number' ? { size: file.size } : {}),
    source,
    contentStatus: 'attached_to_ai_request',
  })
}

function getTalkAttachedFileSourceByPath(currentTaskFiles, composerFiles) {
  const sourceByPath = new Map()

  for (const file of normalizeTalkAttachedFiles(currentTaskFiles)) {
    sourceByPath.set(file.relativePath, 'current_task')
  }

  for (const file of normalizeTalkAttachedFiles(composerFiles)) {
    sourceByPath.set(file.relativePath, 'composer')
  }

  return sourceByPath
}

function getReturnedTalkAttachedFilePaths(value) {
  if (!Array.isArray(value)) {
    return []
  }

  const paths = []
  const seenPaths = new Set()

  for (const item of value) {
    const relativePath =
      item && typeof item === 'object'
        ? normalizeTalkWorkspaceRelativePath(item.relativePath)
        : ''
    if (!relativePath || seenPaths.has(relativePath)) {
      continue
    }

    seenPaths.add(relativePath)
    paths.push(relativePath)
  }

  return paths
}

export function normalizeTalkTask(
  value,
  availableTools = [],
  availableAttachedFiles = null,
) {
  if (!value || typeof value !== 'object') {
    return null
  }

  const label = typeof value.label === 'string' ? value.label.trim() : ''
  const summary = typeof value.summary === 'string' ? value.summary.trim() : ''
  const prompt = typeof value.prompt === 'string' ? value.prompt.trim() : ''
  const tools = normalizeTalkTaskTools(value.tools, availableTools)
  const attachedFiles = Array.isArray(availableAttachedFiles)
    ? normalizeTalkAttachedFilesForModel(value.attachedFiles, availableAttachedFiles)
    : normalizeTalkAttachedFiles(value.attachedFiles)
  const attachments = normalizeTalkImageAttachments(value.attachments)

  if (!label || !prompt) {
    return null
  }

  return {
    label,
    summary,
    prompt,
    tools,
    attachedFiles,
    ...(attachments.length > 0 ? { attachments } : {}),
  }
}

function normalizeTalkHistory(value) {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .filter((turn) => turn && typeof turn === 'object')
    .map((turn) => ({
      role: turn.role === 'marble' ? 'marble' : 'user',
      text: typeof turn.text === 'string' ? turn.text.trim() : '',
    }))
    .filter((turn) => turn.text)
    .slice(-TALK_HISTORY_TURN_LIMIT)
}

function capTalkSaveTaskText(value) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text.length <= TALK_SAVE_TASK_TEXT_LIMIT) {
    return text
  }

  return `${text.slice(0, TALK_SAVE_TASK_TEXT_LIMIT - 3).trimEnd()}...`
}

function normalizeTalkSaveTaskTurns(value) {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .filter((turn) => turn && typeof turn === 'object')
    .map((turn) => {
      const status =
        turn.status === 'running' ||
        turn.status === 'completed' ||
        turn.status === 'failed'
          ? turn.status
          : ''
      const prompt = capTalkSaveTaskText(turn.prompt)
      const assistantText = capTalkSaveTaskText(turn.assistantText)

      return {
        ...(status ? { status } : {}),
        ...(prompt ? { prompt } : {}),
        ...(assistantText ? { assistantText } : {}),
      }
    })
    .filter((turn) => turn.prompt || turn.assistantText)
    .slice(-TALK_SAVE_TASK_TURN_LIMIT)
}

function formatTalkSaveTaskUserPrompt({ label, summary, prompt, turns }) {
  const sections = [
    [
      'CURRENT TASK:',
      JSON.stringify({
        title: label,
        summary,
        prompt,
      }),
    ].join('\n'),
  ]

  if (turns.length > 0) {
    sections.push(
      [
        'CURRENT TASK CHAT:',
        ...turns.map((turn, index) =>
          JSON.stringify({
            turn: index + 1,
            status: turn.status ?? 'unknown',
            userPrompt: turn.prompt ?? '',
            assistantOutput: turn.assistantText ?? '',
          }),
        ),
      ].join('\n'),
    )
  }

  return sections.join('\n\n')
}

function normalizeTalkSavedTaskOutput(value) {
  const title = typeof value?.title === 'string' ? value.title.trim() : ''
  const description =
    typeof value?.description === 'string' ? value.description.trim() : ''
  const prompt = typeof value?.prompt === 'string' ? value.prompt.trim() : ''

  if (!title || !prompt) {
    throw new Error('Marble could not generate a saved task prompt.')
  }

  return {
    title,
    description,
    prompt,
  }
}

function normalizeTalkActiveCards(value) {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .filter((card) => card && typeof card === 'object')
    .map((card) => {
      const attachments = normalizeTalkImageAttachments(card.attachments)
      const artifactPreviews = Array.isArray(card.artifactPreviews)
        ? card.artifactPreviews
            .filter((artifact) => artifact && typeof artifact === 'object')
            .map((artifact) => ({
              path: typeof artifact.path === 'string' ? artifact.path.trim() : '',
              preview:
                typeof artifact.preview === 'string'
                  ? artifact.preview.trim().slice(0, TALK_ACTIVE_CARD_TEXT_LIMIT)
                  : '',
            }))
            .filter((artifact) => artifact.path && artifact.preview)
            .slice(0, TALK_ACTIVE_CARD_ARTIFACT_LIMIT)
        : []

      return {
        id: typeof card.id === 'string' ? card.id.trim() : '',
        label: typeof card.label === 'string' ? card.label.trim() : '',
        summary: typeof card.summary === 'string' ? card.summary.trim() : '',
        status:
          card.status === 'completed' || card.status === 'failed'
            ? card.status
            : 'running',
        ...(typeof card.startedAgo === 'string' && card.startedAgo.trim()
          ? { startedAgo: card.startedAgo.trim().slice(0, 40) }
          : {}),
        ...(typeof card.lastUpdatedAgo === 'string' && card.lastUpdatedAgo.trim()
          ? { lastUpdatedAgo: card.lastUpdatedAgo.trim().slice(0, 40) }
          : {}),
        ...(attachments.length > 0 ? { attachments } : {}),
        ...(typeof card.latestAssistantOutput === 'string' &&
        card.latestAssistantOutput.trim()
          ? {
              latestAssistantOutput: card.latestAssistantOutput
                .trim()
                .slice(0, TALK_ACTIVE_CARD_TEXT_LIMIT),
            }
          : {}),
        ...(artifactPreviews.length > 0 ? { artifactPreviews } : {}),
      }
    })
    .filter((card) => card.id && card.label)
}

function normalizeTalkSelectedChats(value) {
  if (!Array.isArray(value)) {
    return []
  }

  const seenIds = new Set()
  const chats = []

  for (const item of value) {
    if (!item || typeof item !== 'object') {
      continue
    }

    const id = typeof item.id === 'string' ? item.id.trim() : ''
    const label = typeof item.label === 'string' ? item.label.trim() : ''
    if (!id || !label || seenIds.has(id)) {
      continue
    }

    const artifactPreviews = Array.isArray(item.artifactPreviews)
      ? item.artifactPreviews
          .filter((artifact) => artifact && typeof artifact === 'object')
          .map((artifact) => ({
            path: typeof artifact.path === 'string' ? artifact.path.trim() : '',
            preview:
              typeof artifact.preview === 'string'
                ? artifact.preview.trim().slice(0, TALK_ACTIVE_CARD_TEXT_LIMIT)
                : '',
          }))
          .filter((artifact) => artifact.path && artifact.preview)
          .slice(0, TALK_ACTIVE_CARD_ARTIFACT_LIMIT)
      : []

    seenIds.add(id)
    chats.push({
      id,
      label,
      summary: typeof item.summary === 'string' ? item.summary.trim() : '',
      status:
        item.status === 'completed' || item.status === 'failed'
          ? item.status
          : 'running',
      ...(typeof item.startedAgo === 'string' && item.startedAgo.trim()
        ? { startedAgo: item.startedAgo.trim().slice(0, 40) }
        : {}),
      ...(typeof item.lastUpdatedAgo === 'string' && item.lastUpdatedAgo.trim()
        ? { lastUpdatedAgo: item.lastUpdatedAgo.trim().slice(0, 40) }
        : {}),
      ...(typeof item.latestAssistantOutput === 'string' &&
      item.latestAssistantOutput.trim()
        ? {
            latestAssistantOutput: item.latestAssistantOutput
              .trim()
              .slice(0, TALK_ACTIVE_CARD_TEXT_LIMIT),
          }
        : {}),
      ...(artifactPreviews.length > 0 ? { artifactPreviews } : {}),
    })
  }

  return chats
}

function normalizeTalkSelectedTools(value) {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .filter((tool) => tool && typeof tool === 'object')
    .map((tool) => ({
      id: typeof tool.id === 'string' ? tool.id.trim() : '',
      name: typeof tool.name === 'string' ? tool.name.trim() : '',
    }))
    .filter((tool) => tool.id && tool.name)
}

function normalizeTalkAmbientStringList(value, limit) {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, limit)
}

function normalizeTalkAmbientModule(value, itemKey, limit) {
  if (!value || typeof value !== 'object') {
    return { shouldUpdate: false, [itemKey]: [] }
  }

  return {
    shouldUpdate: value.shouldUpdate === true,
    [itemKey]: normalizeTalkAmbientStringList(value[itemKey], limit),
  }
}

function normalizeTalkAmbientSuggestionItems(value, availableTools) {
  if (!Array.isArray(value)) {
    return []
  }

  const availableToolIds = new Set(availableTools.map((tool) => tool.id))
  const seenText = new Set()
  const suggestions = []

  for (const item of value) {
    if (!item || typeof item !== 'object') {
      continue
    }

    const text = typeof item.text === 'string' ? item.text.trim() : ''
    const key = text.toLowerCase().replace(/\s+/g, ' ')
    const toolId = typeof item.toolId === 'string' ? item.toolId.trim() : ''

    if (!text || seenText.has(key)) {
      continue
    }

    seenText.add(key)
    suggestions.push({
      text,
      ...(toolId && availableToolIds.has(toolId) ? { toolId } : {}),
    })
  }

  return suggestions.slice(0, 6)
}

function normalizeTalkAmbientUi(value, availableTools) {
  const availableToolIds = new Set(availableTools.map((tool) => tool.id))
  const rawModules = value && typeof value === 'object' ? value.modules : null
  const rawTools =
    rawModules && typeof rawModules === 'object' ? rawModules.tools : null
  const rawSuggestions =
    rawModules && typeof rawModules === 'object' ? rawModules.suggestions : null
  const toolsModule = normalizeTalkAmbientModule(rawTools, 'orderedIds', 80)
  const suggestionItems = normalizeTalkAmbientSuggestionItems(
    rawSuggestions && typeof rawSuggestions === 'object' ? rawSuggestions.items : null,
    availableTools,
  )
  const orderedIds = []
  const seenIds = new Set()

  for (const id of toolsModule.orderedIds) {
    if (!availableToolIds.has(id) || seenIds.has(id)) {
      continue
    }

    seenIds.add(id)
    orderedIds.push(id)
  }

  return {
    modules: {
      tools: {
        shouldUpdate: toolsModule.shouldUpdate && orderedIds.length > 0,
        orderedIds,
      },
      suggestions: {
        shouldUpdate:
          rawSuggestions &&
          typeof rawSuggestions === 'object' &&
          rawSuggestions.shouldUpdate === true &&
          suggestionItems.length > 0,
        items: suggestionItems,
      },
      files: normalizeTalkAmbientModule(
        rawModules && typeof rawModules === 'object' ? rawModules.files : null,
        'items',
        10,
      ),
    },
  }
}

function normalizeTalkCardUpdate(value, activeCards, availableAttachedFiles = []) {
  if (!value || typeof value !== 'object') {
    return null
  }

  const cardId = typeof value.cardId === 'string' ? value.cardId.trim() : ''
  const prompt = typeof value.prompt === 'string' ? value.prompt.trim() : ''
  const attachedFiles = normalizeTalkAttachedFilesForModel(
    value.attachedFiles,
    availableAttachedFiles,
  )

  if (!cardId || !prompt) {
    return null
  }

  if (!activeCards.some((card) => card.id === cardId)) {
    return null
  }

  return { cardId, prompt, attachedFiles }
}

function normalizeTalkBubbleQuestion(value) {
  if (typeof value !== 'string') {
    return ''
  }

  const normalized = value.replace(/\s+/g, ' ').trim()
  if (!normalized || normalized.length > 120) {
    return ''
  }

  return normalized.endsWith('?') ? normalized : `${normalized}?`
}

export async function generateTalkModeBubbleQuestions(input) {
  const intent = typeof input?.intent === 'string' ? input.intent.trim() : ''
  const previousQuestions = Array.isArray(input?.previousQuestions)
    ? input.previousQuestions
        .filter((question) => typeof question === 'string' && question.trim())
        .map((question) => question.trim())
        .slice(-30)
    : []

  if (!intent || intent.length < 5) {
    return { source: 'ai', questions: [] }
  }

  const userMessage = [
    'CURRENT TALK CONTEXT:',
    intent,
    '',
    'PREVIOUSLY GENERATED TALK BUBBLES:',
    previousQuestions.length > 0
      ? previousQuestions.map((question) => `- ${question}`).join('\n')
      : '- None',
  ].join('\n')

  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'talk.bubble-questions',
    system: TALK_MODE_BUBBLE_QUESTIONS_SYSTEM_PROMPT,
    user: userMessage,
    maxTokens: 180,
    responseSchema: TALK_MODE_BUBBLE_QUESTIONS_RESPONSE_SCHEMA,
    metadata: {
      intentLength: intent.length,
      previousQuestionCount: previousQuestions.length,
    },
  })

  const parsedJson = extractJsonObject(assistantText)
  const questions = Array.isArray(parsedJson?.questions)
    ? parsedJson.questions
        .map(normalizeTalkBubbleQuestion)
        .filter(Boolean)
        .slice(0, 3)
    : []

  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'talk.bubble-questions',
    output: { parsedJson, questions },
  })

  return { source: 'ai', questions }
}

export async function generateTalkModeAmbientUi(input) {
  const message = typeof input?.message === 'string' ? input.message.trim() : ''
  const marbleReply =
    typeof input?.marbleReply === 'string' ? input.marbleReply.trim() : ''
  const availableTools = normalizeTalkAvailableTools(input?.availableTools)
  const mcpToolContextCounts = getTalkMcpToolContextCounts(availableTools)

  if (availableTools.length === 0) {
    return {
      source: 'ai',
      modules: {
        tools: { shouldUpdate: false, orderedIds: [] },
        suggestions: { shouldUpdate: false, items: [] },
        files: { shouldUpdate: false, items: [] },
      },
    }
  }

  const history = normalizeTalkHistory(input?.history)
  const currentTask = normalizeTalkTask(input?.currentTask, availableTools)
  const activeCards = normalizeTalkActiveCards(input?.activeCards)
  const selectedTools = normalizeTalkSelectedTools(input?.selectedTools)
  const memorySection = buildMemoryContextSection(input?.memoryContext)

  const userSections = []

  if (memorySection) {
    userSections.push(['MARBLE MEMORY:', memorySection].join('\n'))
  }

  if (history.length > 0) {
    userSections.push(
      [
        'CONVERSATION SO FAR:',
        ...history.map(
          (turn) => `${turn.role === 'marble' ? 'Marble' : 'User'}: ${turn.text}`,
        ),
      ].join('\n'),
    )
  }

  if (currentTask) {
    userSections.push(
      ['CURRENT DRAFT TASK:', JSON.stringify(currentTask)].join('\n'),
    )
  }

  if (activeCards.length > 0) {
    userSections.push(
      [
        'ACTIVE TASK CARDS:',
        ...activeCards.map((card) => JSON.stringify(card)),
      ].join('\n'),
    )
  }

  if (selectedTools.length > 0) {
    userSections.push(
      [
        'SELECTED TALK TOOLS:',
        ...selectedTools.map((tool) => formatTalkToolForPrompt(tool)),
      ].join('\n'),
    )
  }

  userSections.push(
    [
      'AVAILABLE TOOLS:',
      ...availableTools.map((tool) => formatTalkToolForPrompt(tool)),
    ].join('\n'),
  )
  userSections.push(
    [
      'LATEST USER MESSAGE:',
      message || 'No latest user message yet.',
    ].join('\n'),
  )
  userSections.push(['MARBLE REPLY:', marbleReply || 'None yet.'].join('\n'))

  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'talk.ambient-ui',
    system: TALK_MODE_AMBIENT_UI_SYSTEM_PROMPT,
    user: userSections.join('\n\n'),
    maxTokens: 700,
    responseSchema: TALK_MODE_AMBIENT_UI_RESPONSE_SCHEMA,
    metadata: {
      messageLength: message.length,
      replyLength: marbleReply.length,
      historyTurnCount: history.length,
      hasMemory: Boolean(memorySection),
      hasCurrentTask: Boolean(currentTask),
      activeCardCount: activeCards.length,
      selectedToolCount: selectedTools.length,
      availableToolCount: availableTools.length,
      availableMcpServerCount: mcpToolContextCounts.serverCount,
      availableMcpToolCount: mcpToolContextCounts.toolCount,
      availableMcpToolSchemaCount: mcpToolContextCounts.schemaCount,
    },
  })

  const parsedJson = extractJsonObject(assistantText)
  const ambientUi = normalizeTalkAmbientUi(parsedJson, availableTools)

  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'talk.ambient-ui',
    output: {
      parsedJson,
      returnedToolOrder: ambientUi.modules.tools.orderedIds,
      toolsShouldUpdate: ambientUi.modules.tools.shouldUpdate,
    },
  })

  return { source: 'ai', ...ambientUi }
}

export async function generateTalkModeSavedTask(input) {
  const label = typeof input?.label === 'string' ? input.label.trim() : ''
  const summary = typeof input?.summary === 'string' ? input.summary.trim() : ''
  const prompt = typeof input?.prompt === 'string' ? input.prompt.trim() : ''
  if (!prompt) {
    throw new Error('A task prompt is required to save a task.')
  }

  const turns = normalizeTalkSaveTaskTurns(input?.turns)

  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'talk.save-task',
    system: TALK_MODE_SAVE_TASK_SYSTEM_PROMPT,
    user: formatTalkSaveTaskUserPrompt({
      label,
      summary,
      prompt,
      turns,
    }),
    maxTokens: 900,
    responseSchema: TALK_MODE_SAVE_TASK_RESPONSE_SCHEMA,
    metadata: {
      labelLength: label.length,
      summaryLength: summary.length,
      promptLength: prompt.length,
      turnCount: turns.length,
      assistantContextLength: turns.reduce(
        (total, turn) => total + (turn.assistantText?.length ?? 0),
        0,
      ),
    },
  })

  const parsedJson = extractJsonObject(assistantText)
  const savedTask = normalizeTalkSavedTaskOutput(parsedJson)

  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'talk.save-task',
    output: {
      title: savedTask.title,
      descriptionLength: savedTask.description.length,
      promptLength: savedTask.prompt.length,
    },
  })

  return { source: 'ai', ...savedTask }
}

export async function generateTalkModeTaskGroupLabel(input) {
  const cards = Array.isArray(input?.cards)
    ? input.cards.map((card) => ({
        label: typeof card?.label === 'string' ? card.label.trim() : '',
        summary: typeof card?.summary === 'string' ? card.summary.trim() : '',
      }))
    : []
  if (cards.length === 0 || cards.some((card) => !card.label)) {
    throw new Error('Task card labels are required to name a group.')
  }

  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'talk.task-group-label',
    system: TALK_MODE_TASK_GROUP_LABEL_SYSTEM_PROMPT,
    user: formatTalkTaskGroupLabelUserPrompt(cards),
    responseSchema: TALK_MODE_TASK_GROUP_LABEL_RESPONSE_SCHEMA,
    metadata: { cardCount: cards.length },
  })

  const parsedJson = extractJsonObject(assistantText)
  const label = typeof parsedJson?.label === 'string' ? parsedJson.label.trim() : ''
  if (!label || label.length > 40 || !/^[\x20-\x7E]+$/.test(label)) {
    throw new Error('The model returned an invalid task group label.')
  }

  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'talk.task-group-label',
    output: { label },
  })

  return { source: 'ai', label }
}

export async function generateTalkModeDirectRunMetadata(input) {
  const message = typeof input?.message === 'string' ? input.message.trim() : ''
  if (!message) {
    throw new Error('Direct Talk task metadata requires a message.')
  }

  const taskContextSection = buildTaskContextGenerationSection(input?.taskContext)
  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'talk.direct-run-metadata',
    system: TALK_MODE_DIRECT_RUN_METADATA_SYSTEM_PROMPT,
    user: formatTalkModeDirectRunMetadataUserPrompt({
      message,
      taskContextSection,
    }),
    responseSchema: TALK_MODE_DIRECT_RUN_METADATA_RESPONSE_SCHEMA,
    metadata: {
      messageLength: message.length,
      taskContextTurnCount: Array.isArray(input?.taskContext?.turns)
        ? input.taskContext.turns.length
        : 0,
    },
  })

  const parsedJson = extractJsonObject(assistantText)
  const label = typeof parsedJson?.label === 'string' ? parsedJson.label.trim() : ''
  const summary =
    typeof parsedJson?.summary === 'string' ? parsedJson.summary.trim() : ''
  if (
    !label ||
    label.length > 40 ||
    !summary ||
    !/^[\x20-\x7E]+$/.test(label) ||
    !/^[\x20-\x7E]+$/.test(summary)
  ) {
    throw new Error('The model returned invalid direct Talk task metadata.')
  }

  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'talk.direct-run-metadata',
    output: { label, summaryLength: summary.length },
  })

  return { source: 'ai', requestId, label, summary }
}

export async function generateTalkModeReply(input) {
  const message = typeof input?.message === 'string' ? input.message.trim() : ''
  if (!message) {
    throw new Error('Talk message is required.')
  }

  const availableTools = normalizeTalkAvailableTools(input?.availableTools)
  const executionTools = normalizeTalkExecutionTools(input?.executionTools)
  const suggestedTools = normalizeTalkSuggestedTools(input?.suggestedTools)
  const mcpToolContextCounts = getTalkMcpToolContextCounts(availableTools)
  const executionToolContextCounts = getTalkExecutionToolContextCounts(executionTools)
  const history = normalizeTalkHistory(input?.history)
  const currentTask = normalizeTalkTask(input?.currentTask, availableTools)
  const activeCards = normalizeTalkActiveCards(input?.activeCards)
  const holdingEnabled = input?.holdingEnabled === true
  const composerMode =
    holdingEnabled && input?.composerMode === 'later' ? 'later' : 'now'
  const holdingAccessEnabled = talkModeCanAccessHolding(
    holdingEnabled,
    composerMode,
  )
  const holdingDocument = normalizeHallwayDocument(input?.holdingDocument)
  const holdingIntentions = holdingAccessEnabled
    ? holdingDocument.intentionOrder.map((id) => {
        const intention = holdingDocument.intentionsById[id]
        return {
          id: intention.id,
          title: intention.title,
          dueText: intention.dueText,
          holdingNote: intention.holdingNote,
          details: intention.details,
        }
      })
    : []
  const activeHoldingContext =
    holdingAccessEnabled &&
    input?.activeHoldingContext &&
    typeof input.activeHoldingContext === 'object' &&
    holdingIntentions.some(
      (intention) => intention.id === input.activeHoldingContext.intentionId,
    )
      ? {
          intentionId: input.activeHoldingContext.intentionId,
          question:
            typeof input.activeHoldingContext.question === 'string'
              ? input.activeHoldingContext.question.trim()
              : '',
          draftOpen: input.activeHoldingContext.draftOpen === true,
        }
      : null
  const selectedChats = normalizeTalkSelectedChats(input?.selectedChats)
  const selectedTools = normalizeTalkSelectedTools(input?.selectedTools)
  const attachedFiles = normalizeTalkAttachedFiles(input?.attachedFiles)
  const imageAttachmentContextFiles = Array.isArray(input?.attachmentContextFiles)
    ? input.attachmentContextFiles.slice(0, TALK_ATTACHED_FILE_LIMIT)
    : []
  const availableAttachedFiles = mergeTalkAttachedFiles(
    currentTask?.attachedFiles ?? [],
    attachedFiles,
  )
  const attachedFileSourceByPath = getTalkAttachedFileSourceByPath(
    currentTask?.attachedFiles ?? [],
    attachedFiles,
  )
  const attachedFileContext = await buildTalkAttachedFileContext({
    workspaceRoot: input?.workspaceRoot,
    attachedFiles: availableAttachedFiles,
    officePdfCacheDirectory: input?.officePdfCacheDirectory,
  })
  const replyContextFiles = [
    ...attachedFileContext.contextFiles,
    ...imageAttachmentContextFiles,
  ]
  const memorySection = buildMemoryContextSection(input?.memoryContext)
  const workspaceContextSections = buildTalkModeWorkspaceContextSections({
    workspaceContext: input?.workspaceContext,
    attachedWorkspaceContext: attachedFileContext.workspaceContext,
  })

  const userSections = []

  const taskContextSection = buildTaskContextGenerationSection(
    input?.taskContext,
  )
  if (taskContextSection) {
    userSections.push(taskContextSection)
  }

  userSections.push(
    ...buildTalkModeConversationContextSections({
      memoryContext: input?.memoryContext,
      history,
    }),
  )

  userSections.push(...workspaceContextSections)

  if (currentTask) {
    userSections.push(
      ['CURRENT DRAFT TASK:', JSON.stringify(currentTask)].join('\n'),
    )
  }

  if (activeCards.length > 0) {
    userSections.push(
      [
        'ACTIVE TASK CARDS:',
        ...activeCards.map((card) => JSON.stringify(card)),
      ].join('\n'),
    )
  }

  if (holdingAccessEnabled) {
    userSections.push(formatHallwayCurrentDateForPrompt())
    userSections.push(formatHallwayDocumentForPrompt(holdingDocument))
  }

  userSections.push(['CURRENT COMPOSER MODE:', composerMode].join('\n'))
  if (activeHoldingContext) {
    userSections.push(
      [
        'CURRENT HOLDING CONTEXT:',
        JSON.stringify(activeHoldingContext),
      ].join('\n'),
    )
  }

  if (selectedTools.length > 0) {
    userSections.push(
      [
        'SELECTED TALK TOOLS:',
        ...selectedTools.map((tool) => formatTalkToolForPrompt(tool)),
      ].join('\n'),
    )
  }

  if (selectedChats.length > 0) {
    userSections.push(
      [
        'SELECTED TALK CHATS:',
        ...selectedChats.map((chat) => JSON.stringify(chat)),
      ].join('\n'),
    )
  }

  if (availableAttachedFiles.length > 0) {
    userSections.push(
      [
        'ATTACHED TALK FILES:',
        ...availableAttachedFiles.map((file) =>
          formatTalkAttachedFileForPrompt(
            file,
            attachedFileSourceByPath.get(file.relativePath) ?? 'composer',
          ),
        ),
      ].join('\n'),
    )
  }

  if (availableTools.length > 0) {
    userSections.push(
      [
        'AVAILABLE TALK TOOLS:',
        ...availableTools.map((tool) => formatTalkToolForPrompt(tool)),
      ].join('\n'),
    )
  }

  if (executionTools.length > 0) {
    userSections.push(
      [
        'AVAILABLE EXECUTION TOOLS:',
        ...executionTools.map((tool) => formatTalkExecutionToolForPrompt(tool)),
      ].join('\n'),
    )
  }

  if (suggestedTools.length > 0) {
    userSections.push(
      [
        'SUGGESTED TOOLS:',
        ...suggestedTools.map((tool) => formatTalkExecutionToolForPrompt(tool)),
      ].join('\n'),
    )
  }

  userSections.push(['LATEST USER MESSAGE:', message].join('\n'))

  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'talk.reply',
    system: TALK_MODE_REPLY_SYSTEM_PROMPT,
    user: userSections.join('\n\n'),
    responseSchema: buildTalkModeReplyResponseSchema(
      activeCards,
      holdingIntentions,
      activeHoldingContext,
      holdingEnabled,
      composerMode,
    ),
    thinkingConfig: TALK_REPLY_THINKING_CONFIG,
    contextFiles: replyContextFiles,
    metadata: {
      messageLength: message.length,
      historyTurnCount: history.length,
      hasMemory: Boolean(memorySection),
      hasTaskContext: Boolean(taskContextSection),
      hasCurrentTask: Boolean(currentTask),
      activeCardCount: activeCards.length,
      holdingIntentionCount: holdingIntentions.length,
      hasActiveHoldingContext: Boolean(activeHoldingContext),
      hasOpenHoldingDraft: activeHoldingContext?.draftOpen === true,
      holdingEnabled,
      holdingAccessEnabled,
      composerMode,
      selectedToolCount: selectedTools.length,
      availableToolCount: availableTools.length,
      availableMcpServerCount: mcpToolContextCounts.serverCount,
      availableMcpToolCount: mcpToolContextCounts.toolCount,
      availableMcpToolSchemaCount: mcpToolContextCounts.schemaCount,
      executionToolServerCount: executionToolContextCounts.serverCount,
      executionToolCount: executionToolContextCounts.toolCount,
      executionToolSchemaCount: executionToolContextCounts.schemaCount,
      suggestedToolCount: suggestedTools.length,
      selectedChatCount: selectedChats.length,
      attachedFileCount: attachedFiles.length,
      availableAttachedFileCount: availableAttachedFiles.length,
      workspaceContextFileCount: attachedFileContext.contextFiles.length,
      workspaceContextSummary: attachedFileContext.summary,
      workspaceContextTiming: attachedFileContext.timing,
      hasWorkspaceTree: workspaceContextSections.length > 0,
      attachedImageContextFileCount: imageAttachmentContextFiles.length,
      helperContextFileCount: replyContextFiles.length,
    },
  })

  const parsedJson = extractJsonObject(assistantText)
  const rawAction =
    parsedJson?.action && typeof parsedJson.action === 'object'
      ? parsedJson.action
      : { type: 'none' }
  const actionType = typeof rawAction.type === 'string' ? rawAction.type : 'none'
  const holdingContinueIntentionId =
    holdingAccessEnabled &&
    actionType === 'holding_continue' &&
    activeHoldingContext &&
    rawAction.intentionId === activeHoldingContext.intentionId
      ? activeHoldingContext.intentionId
      : ''
  const reply = typeof parsedJson?.reply === 'string' ? parsedJson.reply.trim() : ''

  if (!reply && !holdingContinueIntentionId) {
    throw new Error('Marble returned no talk reply.')
  }

  const task =
    actionType === 'task'
      ? normalizeTalkTask(rawAction.task, availableTools, availableAttachedFiles)
      : null
  const cardUpdate =
    actionType === 'card_update'
      ? normalizeTalkCardUpdate(
          rawAction.cardUpdate,
          activeCards,
          availableAttachedFiles,
        )
      : null
  const holdingOpenIntentionId =
    holdingAccessEnabled &&
    actionType === 'holding_open' &&
    typeof rawAction.intentionId === 'string' &&
    holdingIntentions.some(
      (intention) => intention.id === rawAction.intentionId.trim(),
    )
      ? rawAction.intentionId.trim()
      : ''
  const holdingPatch =
    actionType === 'holding_patch' && holdingAccessEnabled
      ? normalizeHallwayPatchResult(rawAction, holdingDocument)
      : null
  const returnedAttachedFilePaths = [
    ...getReturnedTalkAttachedFilePaths(rawAction?.task?.attachedFiles),
    ...getReturnedTalkAttachedFilePaths(rawAction?.cardUpdate?.attachedFiles),
  ]
  const acceptedAttachedFilePathSet = new Set([
    ...(task?.attachedFiles ?? []).map((file) => file.relativePath),
    ...(cardUpdate?.attachedFiles ?? []).map((file) => file.relativePath),
  ])
  const droppedAttachedFilePaths = Array.from(new Set(returnedAttachedFilePaths))
    .filter((relativePath) => !acceptedAttachedFilePathSet.has(relativePath))

  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'talk.reply',
    output: {
      hadCurrentTask: Boolean(currentTask),
      returnedTask: Boolean(task),
      returnedCardUpdate: Boolean(cardUpdate),
      returnedHoldingOpenIntentionId: holdingOpenIntentionId || null,
      returnedHoldingContinueIntentionId:
        holdingContinueIntentionId || null,
      returnedHoldingPatchOperationCount: holdingPatch?.patch.length ?? 0,
      attachedImageContextFileCount: imageAttachmentContextFiles.length,
      reply,
      action: task
        ? { type: 'task', task }
        : cardUpdate
          ? { type: 'card_update', cardUpdate }
          : holdingOpenIntentionId
            ? { type: 'holding_open', intentionId: holdingOpenIntentionId }
            : holdingContinueIntentionId
              ? { type: 'holding_continue', intentionId: holdingContinueIntentionId }
              : holdingPatch
                ? { type: 'holding_patch', ...holdingPatch }
                : { type: 'none' },
      ...(droppedAttachedFilePaths.length > 0
        ? { droppedAttachedFilePaths }
        : {}),
    },
  })

  return {
    source: 'ai',
    requestId,
    reply,
    action: task
      ? { type: 'task', task }
      : cardUpdate
        ? { type: 'card_update', cardUpdate }
        : holdingOpenIntentionId
          ? { type: 'holding_open', intentionId: holdingOpenIntentionId }
          : holdingContinueIntentionId
            ? { type: 'holding_continue', intentionId: holdingContinueIntentionId }
            : holdingPatch
              ? { type: 'holding_patch', ...holdingPatch }
              : { type: 'none' },
  }
}
