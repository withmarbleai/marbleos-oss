import {
  logWorkflowLlmEvent,
  requestLoggedSuggestion,
} from './workflow-llm-logging.mjs'
import {
  normalizeMemoryContext,
} from './marble-memory-prompt.mjs'
import {
  buildTaskOutputFolderName,
} from '../shared/marble-output-paths.js'
import {
  collectToolNameSet,
  doesPromptRequestPdfArtifact,
  normalizeBuiltinPromptGroupIdsForPrompt,
  rewriteBuiltinToolNamesInPrompt,
} from './workflow-builtins.mjs'
import { sanitizeSuggestionFilePaths } from './workflow-suggestion-file-paths.mjs'
import {
  APP_WORKFLOW_SUGGESTIONS_SYSTEM_PROMPT as SYSTEM_PROMPT,
  FILE_CONTEXT_SYSTEM_PROMPT,
  FILE_PATH_REPAIR_SYSTEM_PROMPT,
  INPUT_DETECTION_SYSTEM_PROMPT,
  PROMPT_KEYWORD_DETECTION_SYSTEM_PROMPT,
  REFINE_SYSTEM_PROMPT,
  WORKFLOW_AMBIENT_SUGGESTION_COUNT,
  WORKFLOW_AMBIENT_SUGGESTIONS_SYSTEM_PROMPT,
  WORKFLOW_TOOLBAR_TOOLTIP_SYSTEM_PROMPT,
  WORKFLOW_PROMPT_TEMPLATE_APPLY_SYSTEM_PROMPT,
  WORKFLOW_PROMPT_TEMPLATE_SUGGESTIONS_SYSTEM_PROMPT,
  WORKFLOW_PROMPT_TEMPLATE_SYSTEM_PROMPT,
  WORKFLOW_SIMPLE_VIEW_SYSTEM_PROMPT,
  WORKFLOW_SUGGESTION_APP_ID_LIMIT,
  WORKFLOW_SUGGESTION_COUNT,
  WORKFLOW_THREAD_APP_EXTENSION_SYSTEM_PROMPT,
  buildApplyWorkflowPromptTemplateSuggestionUserMessage,
  buildAmbientSuggestionsFallback,
  buildAmbientSuggestionsUserMessage,
  buildInputDetectionUserMessage,
  buildFileContextUserMessage,
  buildGuidanceHistorySection,
  buildPromptKeywordDetectionUserMessage,
  buildRefineUserMessage,
  buildThreadAppExtensionFallback,
  buildSuggestionFilePathRepairUserMessage,
  buildSuggestionUserMessage,
  buildWorkflowPromptTemplateSuggestionsUserMessage,
  buildWorkflowPromptTemplateUserMessage,
  buildWorkflowSimpleViewUserMessage,
  buildWorkflowSuggestionsWorkspaceContextSection as buildWorkspaceContextSection,
  buildWorkflowThreadAppExtensionUserMessage,
  buildToolbarTooltipUserMessage,
  ensureThreadAppExtensionCoversSelectedApps,
  getThreadAppExtensionRequirements,
  getStaticSuggestions,
  normalizeWorkflowSuggestionsWorkspaceContext as normalizeWorkspaceContext,
} from './prompts/app-workflow-suggestions-prompts.mjs'

export { buildMemoryContextSection } from './marble-memory-prompt.mjs'

const DEBUG = process.env.MARBLE_DEBUG_APP_WORKFLOWS === '1'
const WORKFLOW_SUGGESTION_MAX_TOKENS = 10000
const WORKFLOW_SUGGESTIONS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    suggestions: {
      type: 'array',
      maxItems: WORKFLOW_SUGGESTION_COUNT,
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          summary: { type: 'string' },
          outputFolderName: { type: 'string' },
          prompt: { type: 'string' },
          appIds: {
            type: 'array',
            maxItems: WORKFLOW_SUGGESTION_APP_ID_LIMIT,
            items: { type: 'string' },
          },
          filePaths: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: ['label', 'summary', 'outputFolderName', 'prompt', 'appIds', 'filePaths'],
        propertyOrdering: ['label', 'summary', 'outputFolderName', 'prompt', 'appIds', 'filePaths'],
      },
    },
  },
  required: ['suggestions'],
  propertyOrdering: ['suggestions'],
}
const WORKFLOW_AMBIENT_SUGGESTIONS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    suggestions: {
      type: 'array',
      maxItems: WORKFLOW_AMBIENT_SUGGESTION_COUNT,
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          kind: { type: 'string' },
          appIds: {
            type: 'array',
            maxItems: 2,
            items: { type: 'string' },
          },
          filePaths: {
            type: 'array',
            maxItems: 2,
            items: { type: 'string' },
          },
        },
        required: ['text', 'kind', 'appIds', 'filePaths'],
        propertyOrdering: ['text', 'kind', 'appIds', 'filePaths'],
      },
    },
  },
  required: ['suggestions'],
  propertyOrdering: ['suggestions'],
}
const WORKFLOW_TOOLBAR_TOOLTIP_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    descriptions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          groupId: { type: 'string' },
          description: { type: 'string' },
        },
        required: ['groupId', 'description'],
        propertyOrdering: ['groupId', 'description'],
      },
    },
  },
  required: ['descriptions'],
  propertyOrdering: ['descriptions'],
}
const WORKFLOW_FILE_PATH_REPAIR_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    repairs: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          filePaths: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: ['filePaths'],
        propertyOrdering: ['filePaths'],
      },
    },
  },
  required: ['repairs'],
  propertyOrdering: ['repairs'],
}
const DETECTED_INPUTS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    inputs: {
      type: 'array',
      maxItems: 8,
      items: {
        type: 'object',
        properties: {
          key: { type: 'string' },
          label: { type: 'string' },
          required: { type: 'boolean' },
          example: { type: 'string' },
        },
        required: ['key', 'label', 'required', 'example'],
        propertyOrdering: ['key', 'label', 'required', 'example'],
      },
    },
  },
  required: ['inputs'],
  propertyOrdering: ['inputs'],
}
const PROMPT_KEYWORDS_RESPONSE_SCHEMA = {
  type: 'array',
  maxItems: 10,
  items: { type: 'string' },
}
const WORKFLOW_SIMPLE_VIEW_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    slots: {
      type: 'array',
      maxItems: 6,
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          text: { type: 'string' },
        },
        required: ['label', 'text'],
        propertyOrdering: ['label', 'text'],
      },
    },
  },
  required: ['summary', 'slots'],
  propertyOrdering: ['summary', 'slots'],
}
const WORKFLOW_PROMPT_TEMPLATE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    template: { type: 'string' },
    controls: {
      type: 'array',
      maxItems: 8,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          type: { type: 'string', enum: ['editable', 'single-select', 'multi-select'] },
          label: { type: 'string' },
          value: { type: 'string' },
          options: {
            type: 'array',
            maxItems: 8,
            items: { type: 'string' },
          },
          selected: {
            type: 'array',
            maxItems: 8,
            items: { type: 'string' },
          },
          addable: { type: 'boolean' },
        },
        required: ['id', 'type', 'label', 'value', 'options', 'selected', 'addable'],
        propertyOrdering: ['id', 'type', 'label', 'value', 'options', 'selected', 'addable'],
      },
    },
  },
  required: ['template', 'controls'],
  propertyOrdering: ['template', 'controls'],
}
const WORKFLOW_PROMPT_TEMPLATE_SUGGESTIONS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    suggestions: {
      type: 'array',
      maxItems: 6,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          label: { type: 'string' },
          instruction: { type: 'string' },
        },
        required: ['id', 'label', 'instruction'],
        propertyOrdering: ['id', 'label', 'instruction'],
      },
    },
  },
  required: ['suggestions'],
  propertyOrdering: ['suggestions'],
}
const WORKFLOW_PROMPT_TEMPLATE_APPLY_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    label: { type: 'string' },
    summary: { type: 'string' },
    outputFolderName: { type: 'string' },
    prompt: { type: 'string' },
  },
  required: ['label', 'summary', 'outputFolderName', 'prompt'],
  propertyOrdering: ['label', 'summary', 'outputFolderName', 'prompt'],
}
const WORKFLOW_THREAD_DRAFT_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    prompt: { type: 'string' },
  },
  required: ['prompt'],
  propertyOrdering: ['prompt'],
}

/* ------------------------------------------------------------------ */
/*  AI-backed suggestion / detection helpers                      */
/* ------------------------------------------------------------------ */

export function extractJsonObject(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return null
  }

  try {
    return JSON.parse(rawText)
  } catch {
    const match = rawText.match(/\{[\s\S]*\}/)
    if (!match) return null
    try {
      return JSON.parse(match[0])
    } catch {
      return null
    }
  }
}

function extractJsonArray(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return null
  }

  try {
    const parsed = JSON.parse(rawText)
    return Array.isArray(parsed) ? parsed : null
  } catch {
    const match = rawText.match(/\[[\s\S]*\]/)
    if (!match) return null
    try {
      const parsed = JSON.parse(match[0])
      return Array.isArray(parsed) ? parsed : null
    } catch {
      return null
    }
  }
}

function sanitizeSuggestions(value, options = {}) {
  if (!value || typeof value !== 'object' || !('suggestions' in value)) {
    return []
  }

  const validAppIds = new Set(
    Array.isArray(options.validAppIds)
      ? options.validAppIds.filter((appId) => typeof appId === 'string' && appId.trim())
      : [],
  )
  const suggestions = value.suggestions
  if (!Array.isArray(suggestions)) {
    return []
  }

  const selectedGroups = Array.isArray(options.selectedGroups) ? options.selectedGroups : []
  const availableGroups = Array.isArray(options.availableGroups) ? options.availableGroups : []
  const fileContexts = Array.isArray(options.fileContexts) ? options.fileContexts : []
  const eligibleFileContexts = Array.isArray(options.eligibleFileContexts)
    ? options.eligibleFileContexts
    : fileContexts
  const selectedAppIds = new Set(
    selectedGroups
      .map((group) => (typeof group?.id === 'string' ? group.id.trim() : ''))
      .filter(Boolean),
  )
  const promptRewriteGroups = uniqueGroupList([...availableGroups, ...selectedGroups])
  const isAllowedAppId = (appId) =>
    (validAppIds.size === 0 || validAppIds.has(appId)) &&
    (selectedAppIds.size === 0 || selectedAppIds.has(appId))
  const selectedFallbackAppIds = () =>
    uniqueGroupList(selectedGroups)
      .map((group) => group.id)
      .filter(isAllowedAppId)
      .slice(0, WORKFLOW_SUGGESTION_APP_ID_LIMIT)

  const sanitizedSuggestions = suggestions
    .map((item) => {
      if (!item || typeof item !== 'object') return null
      const label = typeof item.label === 'string' ? item.label.trim() : ''
      const summary =
        typeof item.summary === 'string' ? item.summary.replace(/\s+/g, ' ').trim() : ''
      const prompt = typeof item.prompt === 'string' ? item.prompt.trim() : ''
      const appIds = Array.isArray(item.appIds)
        ? item.appIds
            .filter((appId) => typeof appId === 'string' && appId.trim())
            .map((appId) => appId.trim())
            .filter((appId, index, list) => list.indexOf(appId) === index)
            .filter(isAllowedAppId)
            .slice(0, WORKFLOW_SUGGESTION_APP_ID_LIMIT)
        : []
      const filePaths = sanitizeSuggestionFilePaths(item.filePaths, {
        eligibleFileContexts,
      })
      if (!label || !prompt) return null
      const inferredAppIds =
        appIds.length > 0
          ? appIds
          : inferSuggestionAppIds({
              label,
              summary,
              prompt,
              selectedGroups,
              availableGroups,
              fileContexts,
            }).filter(isAllowedAppId)
      const rewrittenPrompt = rewriteBuiltinToolNamesInPrompt(prompt, promptRewriteGroups)
      let promptScopedAppIds = filterSuggestionAppIdsForPrompt(
        inferredAppIds,
        rewrittenPrompt,
      )

      if (promptScopedAppIds.length === 0 && inferredAppIds.length > 0) {
        promptScopedAppIds = filterSuggestionAppIdsForPrompt(
          inferSuggestionAppIds({
            label,
            summary,
            prompt,
            selectedGroups,
            availableGroups,
            fileContexts,
          }).filter(isAllowedAppId),
          rewrittenPrompt,
        )
      }

      if (promptScopedAppIds.length === 0 && selectedAppIds.size > 0) {
        promptScopedAppIds = selectedFallbackAppIds()
      }

      return {
        label: label.split(/\s+/).slice(0, 5).join(' '),
        summary,
        outputFolderName: buildTaskOutputFolderName({
          outputFolderName: item.outputFolderName,
          label,
          prompt: rewrittenPrompt,
        }),
        prompt: rewrittenPrompt,
        appIds: promptScopedAppIds.slice(0, WORKFLOW_SUGGESTION_APP_ID_LIMIT),
        filePaths,
      }
    })
    .filter(Boolean)

  return withUniqueSuggestionOutputFolderNames(sanitizedSuggestions)
    .slice(0, WORKFLOW_SUGGESTION_COUNT)
}

function withUniqueSuggestionOutputFolderNames(suggestions) {
  const seen = new Map()

  return suggestions.map((suggestion) => {
    const baseFolderName = buildTaskOutputFolderName({
      outputFolderName: suggestion.outputFolderName,
      label: suggestion.label,
      prompt: suggestion.prompt,
    })
    const count = seen.get(baseFolderName) ?? 0
    seen.set(baseFolderName, count + 1)

    if (count === 0) {
      return {
        ...suggestion,
        outputFolderName: baseFolderName,
      }
    }

    return {
      ...suggestion,
      outputFolderName: buildTaskOutputFolderName({
        outputFolderName: `${baseFolderName}-${count + 1}`,
      }),
    }
  })
}

function getFilePathRepairCandidates(suggestions) {
  return suggestions
    .map((suggestion, index) => ({ suggestion, index }))
    .filter(
      ({ suggestion }) =>
        !Array.isArray(suggestion?.filePaths) || suggestion.filePaths.length === 0,
    )
}

function applySuggestionFilePathRepairs({
  suggestions,
  repairCandidates,
  parsedRepair,
  eligibleFileContexts,
}) {
  const repairs =
    parsedRepair && typeof parsedRepair === 'object' && Array.isArray(parsedRepair.repairs)
      ? parsedRepair.repairs
      : []

  if (repairs.length === 0) {
    return suggestions
  }

  const repairedBySuggestionIndex = new Map()

  repairCandidates.forEach(({ index }, repairIndex) => {
    const repairedFilePaths = sanitizeSuggestionFilePaths(repairs[repairIndex]?.filePaths, {
      eligibleFileContexts,
    })
    repairedBySuggestionIndex.set(index, repairedFilePaths)
  })

  return suggestions.map((suggestion, index) => {
    if (!repairedBySuggestionIndex.has(index)) {
      return suggestion
    }

    return {
      ...suggestion,
      filePaths: repairedBySuggestionIndex.get(index),
    }
  })
}

async function repairMissingSuggestionFilePaths({
  suggestions,
  eligibleFileContexts,
  scope,
  metadata = {},
}) {
  const fileContexts = Array.isArray(eligibleFileContexts)
    ? eligibleFileContexts.filter((file) => file?.relativePath)
    : []
  const repairCandidates = getFilePathRepairCandidates(suggestions)

  if (repairCandidates.length === 0 || fileContexts.length === 0) {
    return suggestions
  }

  const repairScope = `${scope}.file-path-repair`
  const userMessage = buildSuggestionFilePathRepairUserMessage({
    repairCandidates,
    fileContexts,
  })

  try {
    const { requestId, assistantText } = await requestLoggedSuggestion({
      scope: repairScope,
      system: FILE_PATH_REPAIR_SYSTEM_PROMPT,
      user: userMessage,
      maxTokens: 2000,
      responseSchema: WORKFLOW_FILE_PATH_REPAIR_RESPONSE_SCHEMA,
      metadata: {
        ...metadata,
        repairCandidateCount: repairCandidates.length,
        selectedFiles: fileContexts.map((file) => file.relativePath),
      },
    })
    const parsedRepair = extractJsonObject(assistantText)
    const repairedSuggestions = applySuggestionFilePathRepairs({
      suggestions,
      repairCandidates,
      parsedRepair,
      eligibleFileContexts: fileContexts,
    })

    logWorkflowLlmEvent('llm.parsed', {
      requestId,
      scope: repairScope,
      output: {
        parsedJson: parsedRepair,
        suggestions: repairedSuggestions,
      },
    })

    return repairedSuggestions
  } catch (error) {
    logWorkflowLlmEvent('llm.file-path-repair.failed', {
      scope: repairScope,
      error,
      repairCandidateCount: repairCandidates.length,
    })
    return suggestions
  }
}

function filterSuggestionAppIdsForPrompt(appIds, prompt) {
  const promptScopedBuiltinIds = new Set(
    normalizeBuiltinPromptGroupIdsForPrompt(appIds, prompt),
  )

  return appIds.filter((appId) => {
    if (!appId.startsWith('__builtin_')) {
      return true
    }

    if (appId === '__builtin_pdf') {
      return promptScopedBuiltinIds.has(appId)
    }

    return true
  })
}

function normalizeWorkflowCapabilityTools(tools) {
  if (!Array.isArray(tools)) {
    return []
  }

  return tools
    .filter((tool) => tool && typeof tool === 'object')
    .map((tool) => {
      const name = typeof tool.name === 'string' ? tool.name.trim() : ''
      const displayName =
        typeof tool.displayName === 'string' ? tool.displayName.trim() : ''
      const description =
        typeof tool.description === 'string' ? tool.description : null

      if (!name && !displayName) {
        return null
      }

      return {
        ...(name ? { name } : {}),
        ...(displayName ? { displayName } : {}),
        description,
      }
    })
    .filter(Boolean)
}

function normalizeWorkflowCapabilityGroups(groups) {
  if (!Array.isArray(groups)) {
    return []
  }

  return groups
    .filter((group) => group && typeof group === 'object' && typeof group.name === 'string')
    .map((group) => ({
      id: typeof group.id === 'string' ? group.id : group.name,
      name: group.name,
      tools: normalizeWorkflowCapabilityTools(group.tools),
    }))
}

const AMBIENT_FILE_RELEVANCE_STOPWORDS = new Set([
  'and',
  'are',
  'but',
  'can',
  'for',
  'from',
  'get',
  'how',
  'into',
  'like',
  'non',
  'not',
  'out',
  'people',
  'ppl',
  'regular',
  'the',
  'this',
  'want',
  'what',
  'with',
  'work',
])

function tokenizeAmbientRelevanceText(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return []
  }

  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .map((token) =>
      token
        .replace(/(?:ing|ies|ied|es|s)$/u, (suffix) => (suffix === 'ies' ? 'y' : ''))
        .trim(),
    )
    .filter(
      (token) =>
        token.length >= 2 &&
        !AMBIENT_FILE_RELEVANCE_STOPWORDS.has(token),
    )
}

function isAmbientFileRelevant(filePath, relevanceTokens) {
  if (!filePath || relevanceTokens.size === 0) {
    return false
  }

  const fileTokens = tokenizeAmbientRelevanceText(filePath)
  return fileTokens.some((token) => relevanceTokens.has(token))
}

function sanitizeAmbientSuggestions(value, options = {}) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.suggestions)) {
    return []
  }

  const count =
    typeof options.count === 'number' && Number.isFinite(options.count)
      ? options.count
      : WORKFLOW_AMBIENT_SUGGESTION_COUNT
  const validAppIds = new Set(
    Array.isArray(options.validAppIds)
      ? options.validAppIds.filter((appId) => typeof appId === 'string' && appId.trim())
      : [],
  )
  const validFilePaths = new Set(
    Array.isArray(options.validFilePaths)
      ? options.validFilePaths.filter((filePath) => typeof filePath === 'string' && filePath.trim())
      : [],
  )
  const selectedFilePaths = new Set(
    Array.isArray(options.selectedFilePaths)
      ? options.selectedFilePaths.filter((filePath) => typeof filePath === 'string' && filePath.trim())
      : [],
  )
  const relevanceTokens = new Set(tokenizeAmbientRelevanceText(options.relevanceText))
  const seen = new Set()
  const validKinds = new Set(['prompt', 'tool', 'file', 'idea'])

  return value.suggestions
    .map((item) => {
      if (!item || typeof item !== 'object') return null
      const text =
        typeof item.text === 'string' ? item.text.replace(/\s+/g, ' ').trim() : ''
      const normalized = text.toLowerCase()
      if (!text || text.length < 3 || seen.has(normalized)) {
        return null
      }
      if (/^(?:open|read)\b/i.test(text)) {
        return null
      }

      seen.add(normalized)
      const kind = typeof item.kind === 'string' ? item.kind.trim().toLowerCase() : 'idea'
      const appIds = Array.isArray(item.appIds)
        ? item.appIds
            .filter((appId) => typeof appId === 'string' && appId.trim())
            .map((appId) => appId.trim())
            .filter((appId, index, list) => list.indexOf(appId) === index)
            .filter((appId) => validAppIds.size === 0 || validAppIds.has(appId))
            .slice(0, 2)
        : []
      const filePaths = Array.isArray(item.filePaths)
        ? item.filePaths
            .filter((filePath) => typeof filePath === 'string' && filePath.trim())
            .map((filePath) => filePath.trim())
            .filter((filePath, index, list) => list.indexOf(filePath) === index)
            .filter((filePath) => validFilePaths.size === 0 || validFilePaths.has(filePath))
            .filter(
              (filePath) =>
                selectedFilePaths.has(filePath) ||
                isAmbientFileRelevant(filePath, relevanceTokens),
            )
            .slice(0, 2)
        : []
      if (/\.(?:csv|md|markdown|txt|pdf|docx?|xlsx?|json|html?)\b/i.test(text) && filePaths.length === 0) {
        return null
      }

      return {
        text: text.slice(0, 54),
        kind: filePaths.length > 0 ? 'file' : validKinds.has(kind) ? kind : 'idea',
        appIds,
        filePaths,
      }
    })
    .filter(Boolean)
    .slice(0, count)
}

function sanitizeDetectedInputs(value) {
  if (!value || typeof value !== 'object' || !('inputs' in value)) {
    return []
  }

  const inputs = value.inputs
  if (!Array.isArray(inputs)) {
    return []
  }

  return inputs
    .map((item) => {
      if (!item || typeof item !== 'object') return null
      const key = typeof item.key === 'string' ? item.key.trim() : ''
      const label = typeof item.label === 'string' ? item.label.trim() : ''
      const required = item.required !== false
      const example = typeof item.example === 'string' ? item.example.trim() : ''
      if (!key || !label) return null
      return { key, label, required, defaultValue: '', example }
    })
    .filter(Boolean)
    .slice(0, 8)
}

function sanitizePromptKeywords(value, prompt, blockedToolNames = new Set()) {
  if (!Array.isArray(value) || typeof prompt !== 'string' || !prompt.trim()) {
    return []
  }

  const lowerPrompt = prompt.toLowerCase()
  const seen = new Set()
  const normalized = []
  const isLikelyToolIdentifier = (value) =>
    /^(get|list|find|search|fetch|retrieve|read|create|update|delete|remove|add|send|post|run|scrape|analyze)_[a-z0-9]+(?:_[a-z0-9]+)+$/i.test(
      value.trim(),
    )

  for (const item of value) {
    const rawKeyword = typeof item === 'string' ? item.trim() : ''
    if (!rawKeyword) {
      continue
    }

    let keyword = rawKeyword
    if (!prompt.includes(keyword)) {
      const matchIndex = lowerPrompt.indexOf(rawKeyword.toLowerCase())
      if (matchIndex === -1) {
        continue
      }
      keyword = prompt.slice(matchIndex, matchIndex + rawKeyword.length)
    }

    const signature = keyword.toLowerCase()
    if (seen.has(signature) || blockedToolNames.has(signature) || isLikelyToolIdentifier(keyword)) {
      continue
    }

    seen.add(signature)
    normalized.push(keyword)

    if (normalized.length >= 10) {
      break
    }
  }

  return normalized
}

function resolvePromptSubstring(prompt, rawValue) {
  const trimmedValue = typeof rawValue === 'string' ? rawValue.trim() : ''
  if (!trimmedValue || typeof prompt !== 'string' || !prompt.trim()) {
    return ''
  }

  if (prompt.includes(trimmedValue)) {
    return trimmedValue
  }

  const lowerPrompt = prompt.toLowerCase()
  const matchIndex = lowerPrompt.indexOf(trimmedValue.toLowerCase())
  if (matchIndex === -1) {
    return ''
  }

  return prompt.slice(matchIndex, matchIndex + trimmedValue.length)
}

function sanitizeSimpleViewResult(value, prompt, services = []) {
  if (!value || typeof value !== 'object') {
    return { summary: '', slots: [] }
  }

  const rawSummary = typeof value.summary === 'string' ? value.summary.trim() : ''
  const serviceNames = new Set(
    services
      .filter((service) => typeof service === 'string' && service.trim())
      .map((service) => service.trim().toLowerCase()),
  )
  const seen = new Set()
  const slots = Array.isArray(value.slots)
    ? value.slots
        .map((slot, index) => {
          if (!slot || typeof slot !== 'object') {
            return null
          }

          const label = typeof slot.label === 'string' ? slot.label.trim() : ''
          const resolvedText = resolvePromptSubstring(prompt, slot.text)
          if (!label || !resolvedText) {
            return null
          }

          const normalizedText = resolvedText.toLowerCase()
          if (seen.has(normalizedText) || serviceNames.has(normalizedText)) {
            return null
          }

          if (/^[a-z0-9]+(?:_[a-z0-9]+)+$/i.test(resolvedText)) {
            return null
          }

          seen.add(normalizedText)
          return {
            id: `slot-${index + 1}`,
            label,
            text: resolvedText,
          }
        })
        .filter(Boolean)
        .slice(0, 6)
    : []

  return {
    summary: rawSummary,
    slots,
  }
}

async function requestSuggestions({
  selectedGroups,
  availableGroups,
  workspaceContext,
  memoryContext,
  guidanceHistory,
  helperContextFiles,
  helperContextSkipped,
  helperContextSummary,
  helperContextTiming,
}) {
  const validAppIds = availableGroups.map((group) => group.id)
  const normalizedWorkspaceContext = normalizeWorkspaceContext(workspaceContext, {
    fileLimit: 24,
  })
  const normalizedMemoryContext = normalizeMemoryContext(memoryContext)
  const normalizedGuidanceHistory = normalizeGuidanceHistory(guidanceHistory)
  const userMessage = buildSuggestionUserMessage({
    selectedGroups,
    availableGroups,
    workspaceContext,
    memoryContext,
    guidanceHistory: normalizedGuidanceHistory,
  })

  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'canvas.generate',
    system: SYSTEM_PROMPT,
    user: userMessage,
    maxTokens: WORKFLOW_SUGGESTION_MAX_TOKENS,
    responseSchema: WORKFLOW_SUGGESTIONS_RESPONSE_SCHEMA,
    contextFiles: helperContextFiles,
    metadata: {
      selectedGroups: selectedGroups.map((group) => ({ id: group.id, name: group.name })),
      availableGroups: availableGroups.map((group) => ({ id: group.id, name: group.name })),
      workspaceFiles: normalizedWorkspaceContext.files.map((file) => file.relativePath),
      attachedFiles: Array.isArray(helperContextFiles)
        ? helperContextFiles.map((file) => file.relativePath)
        : [],
      skippedFiles: Array.isArray(helperContextSkipped) ? helperContextSkipped : [],
      contextSummary: helperContextSummary ?? null,
      contextTiming: helperContextTiming ?? null,
      hasWorkspaceTree: Boolean(normalizedWorkspaceContext.tree),
      hasMemory: Boolean(normalizedMemoryContext.effectiveText),
      hasGuidance: normalizedGuidanceHistory.length > 0,
      guidanceHistoryCount: normalizedGuidanceHistory.length,
      guidanceHistory: normalizedGuidanceHistory,
    },
  })
  const parsedJson = extractJsonObject(assistantText)
  const suggestions = sanitizeSuggestions(parsedJson, {
    validAppIds,
    selectedGroups,
    availableGroups,
    fileContexts: normalizedWorkspaceContext.files,
    eligibleFileContexts: normalizedWorkspaceContext.files,
  })
  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'canvas.generate',
    output: {
      parsedJson,
      suggestions,
    },
  })
  return suggestions
}

async function requestDetectedInputs({ prompt, services = [], groups = [], memoryContext }) {
  const normalizedMemoryContext = normalizeMemoryContext(memoryContext)
  const userMessage = buildInputDetectionUserMessage({
    prompt,
    services,
    groups,
    memoryContext,
  })
  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'canvas.input-detection',
    system: INPUT_DETECTION_SYSTEM_PROMPT,
    user: userMessage,
    maxTokens: 500,
    responseSchema: DETECTED_INPUTS_RESPONSE_SCHEMA,
    metadata: {
      services,
      groups: groups.map((group) => ({ id: group.id, name: group.name })),
      promptLength: prompt.length,
      hasMemory: Boolean(normalizedMemoryContext.effectiveText),
    },
  })
  const parsedJson = extractJsonObject(assistantText)
  const inputs = sanitizeDetectedInputs(parsedJson)
  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'canvas.input-detection',
    output: {
      parsedJson,
      inputs,
    },
  })
  return inputs
}

async function requestPromptKeywords({
  prompt,
  services = [],
  groups = [],
  memoryContext,
}) {
  const normalizedMemoryContext = normalizeMemoryContext(memoryContext)
  const userMessage = buildPromptKeywordDetectionUserMessage({
    prompt,
    services,
    groups,
    memoryContext,
  })
  const blockedToolNames = collectToolNameSet(groups)
  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'canvas.prompt-keywords',
    system: PROMPT_KEYWORD_DETECTION_SYSTEM_PROMPT,
    user: userMessage,
    maxTokens: 300,
    responseSchema: PROMPT_KEYWORDS_RESPONSE_SCHEMA,
    metadata: {
      services,
      groups: groups.map((group) => ({ id: group.id, name: group.name })),
      promptLength: prompt.length,
      hasMemory: Boolean(normalizedMemoryContext.effectiveText),
    },
  })
  const parsedJson = extractJsonArray(assistantText)
  const keywords = sanitizePromptKeywords(parsedJson, prompt, blockedToolNames)
  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'canvas.prompt-keywords',
    output: {
      parsedJson,
      keywords,
    },
  })
  return keywords
}

function buildSimpleViewSummaryFallback(prompt) {
  const collapsed = typeof prompt === 'string' ? prompt.replace(/\s+/g, ' ').trim() : ''
  if (!collapsed) {
    return ''
  }

  const withoutToolIds = collapsed
    .replace(/\b[a-z0-9]+(?:_[a-z0-9]+){1,}\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()

  const sentences = withoutToolIds
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)

  if (sentences.length === 0) {
    return withoutToolIds
  }

  return sentences.slice(0, 2).join(' ')
}

function buildSimpleViewSlotsFallback(prompt, services = []) {
  const seen = new Set()
  const serviceNames = new Set(
    services
      .filter((service) => typeof service === 'string' && service.trim())
      .map((service) => service.trim().toLowerCase()),
  )
  const slots = []
  const addSlot = (label, text) => {
    const resolvedText = resolvePromptSubstring(prompt, text)
    if (!label || !resolvedText) {
      return
    }

    const normalizedText = resolvedText.toLowerCase()
    if (seen.has(normalizedText) || serviceNames.has(normalizedText)) {
      return
    }

    if (/^[a-z0-9]+(?:_[a-z0-9]+)+$/i.test(resolvedText)) {
      return
    }

    seen.add(normalizedText)
    slots.push({
      id: `slot-${slots.length + 1}`,
      label,
      text: resolvedText,
    })
  }

  for (const match of prompt.matchAll(/\br\/[a-z0-9_]+\b/gi)) {
    addSlot('Subreddit', match[0])
  }
  for (const match of prompt.matchAll(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi)) {
    addSlot('Email', match[0])
  }
  for (const match of prompt.matchAll(/(^|[\s(])([#@][a-z0-9_.-]{2,})\b/gi)) {
    addSlot(match[2].startsWith('#') ? 'Channel' : 'Username', match[2])
  }
  for (const match of prompt.matchAll(/\b([a-z0-9][a-z0-9 ._-]{2,})\s+(subreddit|channel|calendar|workspace|repo|repository|board|base|server|document|doc|file)\b/gi)) {
    const label = match[2]
      ? `${match[2].charAt(0).toUpperCase()}${match[2].slice(1)}`
      : 'Value'
    addSlot(label, match[1].trim())
  }
  for (const match of prompt.matchAll(/\b(today|tomorrow|tonight|this week|next week|\d{1,2}(?::\d{2})?\s?(?:am|pm))\b/gi)) {
    addSlot('Time', match[0])
  }
  for (const match of prompt.matchAll(/\b(after|before|over|under|above|below)\s+([0-9]+(?:\.[0-9]+)?\s?[a-z%]+)\b/gi)) {
    addSlot('Threshold', match[2])
  }

  return slots.slice(0, 6)
}

function workflowPromptTemplateControlId(value, index) {
  const normalized =
    typeof value === 'string'
      ? value
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
      : ''

  return normalized || `control_${index + 1}`
}

function uniqueStringList(values, maxItems = 8) {
  const seen = new Set()
  const result = []

  for (const value of Array.isArray(values) ? values : []) {
    if (typeof value !== 'string') {
      continue
    }

    const trimmed = value.trim()
    const signature = trimmed.toLowerCase()
    if (!trimmed || seen.has(signature)) {
      continue
    }

    seen.add(signature)
    result.push(trimmed)
    if (result.length >= maxItems) {
      break
    }
  }

  return result
}

function promptUsesSpreadsheetOutput(prompt, services = []) {
  const text = `${prompt ?? ''} ${services.join(' ')}`.toLowerCase()
  return /\b(spreadsheet|sheet|sheets|table|csv|xlsx|excel)\b/.test(text)
}

const WORKFLOW_GRAPHIC_SIZE_PRESETS = Object.freeze([
  { label: 'Instagram Post', width: 1080, height: 1080, terms: ['instagram post', 'square'] },
  {
    label: 'Instagram Portrait',
    width: 1080,
    height: 1350,
    terms: ['instagram portrait', 'portrait', '4:5'],
  },
  {
    label: 'Instagram Story',
    width: 1080,
    height: 1920,
    terms: ['instagram story', 'story', '9:16'],
  },
  {
    label: 'Facebook Cover',
    width: 1640,
    height: 924,
    terms: ['facebook cover'],
  },
  {
    label: 'X / Twitter Post',
    width: 1600,
    height: 900,
    terms: ['twitter post', 'x post', '16:9'],
  },
])

function formatWorkflowGraphicSizePreset(preset) {
  return `${preset.label} (${preset.width}x${preset.height})`
}

function promptUsesGraphicOutput(prompt, services = []) {
  const text = `${prompt ?? ''} ${services.join(' ')}`.toLowerCase()
  return /\b(graphic|image|visual|mood board|moodboard|social post|poster|infographic|diagram|chart|creative|instagram)\b/.test(
    text,
  )
}

function promptHasExplicitDimensions(prompt) {
  const text = typeof prompt === 'string' ? prompt.toLowerCase() : ''
  return (
    /\b\d{3,5}\s*[x×]\s*\d{3,5}\b/.test(text) ||
    /\b\d{1,2}\s*:\s*\d{1,2}\b/.test(text) ||
    /\b(instagram post|instagram portrait|instagram story|facebook cover|twitter post|x post)\b/.test(
      text,
    )
  )
}

function isWorkflowGraphicSizeText(value) {
  if (typeof value !== 'string') {
    return false
  }

  return (
    /\b\d{3,5}\s*(?:x|\u00d7)\s*\d{3,5}\b/i.test(value) ||
    /\b\d{1,2}\s*:\s*\d{1,2}\b/i.test(value) ||
    /\b(instagram post|instagram portrait|instagram story|facebook cover|x \/ twitter post|twitter post|x post)\b/i.test(
      value,
    )
  )
}

function isWorkflowGraphicSizeControl(control) {
  const labelText = `${control?.id ?? ''} ${control?.label ?? ''}`
  if (
    /\b(dimensions?|sizing|aspect(?:\s+ratio)?|(?:canvas|graphic|image|output|platform)\s+sizes?)\b/i.test(
      labelText,
    )
  ) {
    return true
  }

  const values = [
    typeof control?.value === 'string' ? control.value : '',
    ...(Array.isArray(control?.selected) ? control.selected : []),
    ...(Array.isArray(control?.options) ? control.options : []),
  ]

  return values.some(isWorkflowGraphicSizeText)
}

function getDefaultWorkflowGraphicSizePreset(prompt) {
  const text = typeof prompt === 'string' ? prompt.toLowerCase() : ''

  for (const preset of WORKFLOW_GRAPHIC_SIZE_PRESETS) {
    if (
      text.includes(`${preset.width}x${preset.height}`) ||
      text.includes(`${preset.width}×${preset.height}`) ||
      preset.terms.some((term) => text.includes(term))
    ) {
      return preset
    }
  }

  if (text.includes('instagram')) {
    return WORKFLOW_GRAPHIC_SIZE_PRESETS[0]
  }

  return WORKFLOW_GRAPHIC_SIZE_PRESETS[0]
}

function findWorkflowGraphicSizeText(prompt) {
  if (typeof prompt !== 'string') {
    return ''
  }

  const preset = getDefaultWorkflowGraphicSizePreset(prompt)
  const presetText = formatWorkflowGraphicSizePreset(preset)
  if (prompt.includes(presetText)) {
    return presetText
  }

  const exactSizeMatch = prompt.match(/\b\d{3,5}\s*[x×]\s*\d{3,5}\b/)
  if (exactSizeMatch?.[0]) {
    return exactSizeMatch[0]
  }

  const namedMatch = prompt.match(
    /\b(?:Instagram Post|Instagram Portrait|Instagram Story|Facebook Cover|X \/ Twitter Post|Twitter Post|X Post)\b/i,
  )
  if (namedMatch?.[0]) {
    return namedMatch[0]
  }

  return ''
}

function promptHasExplicitColumns(prompt) {
  const text = typeof prompt === 'string' ? prompt.toLowerCase() : ''
  return (
    /\b(columns?|fields?)\s*:/.test(text) ||
    /\bwith\s+(?:the\s+)?(?:following\s+)?columns?\b/.test(text)
  )
}

function extractWorkflowSpreadsheetColumns(prompt) {
  if (typeof prompt !== 'string') {
    return []
  }

  const match = prompt.match(/\bcolumns?\s*:\s*([^.!?\n]+)/i)
  if (!match?.[1]) {
    return []
  }

  return uniqueStringList(
    match[1]
      .split(/,|\band\b/gi)
      .map((column) => column.trim().replace(/^["']|["']$/g, '')),
    8,
  )
}

function buildDefaultWorkflowSpreadsheetColumns(prompt) {
  const text = typeof prompt === 'string' ? prompt.toLowerCase() : ''

  if (/\b(reddit|subreddit|post|comment|discussion|forum)\b/.test(text)) {
    return ['Source', 'Post Title', 'Key Theme', 'Sentiment', 'Top Comment', 'URL']
  }

  if (/\b(product|price|budget|recommend|review)\b/.test(text)) {
    return ['Product', 'Price', 'Sentiment', 'Top Comment', 'Source']
  }

  if (/\b(email|inbox|attachment|document)\b/.test(text)) {
    return ['Document Type', 'Sender', 'Date Received', 'Status', 'Link']
  }

  return ['Item', 'Source', 'Key Detail', 'Sentiment', 'Notes']
}

function ensureWorkflowPromptTemplateColumnControl(
  result,
  prompt,
  attachedToolNames = [],
) {
  if (!promptUsesSpreadsheetOutput(prompt, attachedToolNames)) {
    return result
  }

  const columns = extractWorkflowSpreadsheetColumns(prompt)
  if (columns.length === 0) {
    return result
  }

  const hasColumnControl = result.controls.some((control) =>
    /\b(columns?|fields?)\b/i.test(`${control.id ?? ''} ${control.label ?? ''}`),
  )
  if (hasColumnControl) {
    return result
  }

  const columnList = columns.join(', ')
  const replacementId = result.controls.some((control) => control.id === 'columns')
    ? `columns_${result.controls.length + 1}`
    : 'columns'

  if (!result.template.includes(columnList)) {
    return result
  }

  return {
    ...result,
    template: result.template.replace(columnList, `{${replacementId}}`),
    controls: [
      ...result.controls,
      {
        id: replacementId,
        type: 'editable',
        label: 'columns',
        value: columnList,
        options: [],
        selected: [],
        addable: false,
      },
    ],
  }
}

function ensureWorkflowPromptTemplateGraphicSizeControl(
  result,
  prompt,
  attachedToolNames = [],
) {
  if (!promptUsesGraphicOutput(prompt, attachedToolNames)) {
    return result
  }

  const sizeText = findWorkflowGraphicSizeText(prompt)
  if (!sizeText) {
    return result
  }

  const hasSizeControl = result.controls.some((control) =>
    isWorkflowGraphicSizeControl(control),
  )
  if (hasSizeControl) {
    return result
  }

  if (!result.template.includes(sizeText)) {
    return result
  }

  const selectedPreset = getDefaultWorkflowGraphicSizePreset(sizeText)
  const selectedValue = formatWorkflowGraphicSizePreset(selectedPreset)
  const options = uniqueStringList(
    [
      selectedValue,
      ...WORKFLOW_GRAPHIC_SIZE_PRESETS.map((preset) =>
        formatWorkflowGraphicSizePreset(preset),
      ),
    ],
    8,
  )
  const replacementId = result.controls.some((control) => control.id === 'dimensions')
    ? `dimensions_${result.controls.length + 1}`
    : 'dimensions'

  return {
    ...result,
    template: result.template.replace(sizeText, `{${replacementId}}`),
    controls: [
      ...result.controls,
      {
        id: replacementId,
        type: 'single-select',
        label: 'dimensions',
        value: '',
        options,
        selected: [selectedValue],
        addable: false,
      },
    ],
  }
}

function sanitizeWorkflowPromptTemplateResult(value, prompt, attachedToolNames = []) {
  if (!value || typeof value !== 'object') {
    return { template: '', controls: [] }
  }

  const rawTemplate = typeof value.template === 'string' ? value.template.trim() : ''
  const rawControls = Array.isArray(value.controls) ? value.controls : []
  if (!rawTemplate || rawControls.length === 0) {
    return { template: '', controls: [] }
  }

  const seenIds = new Set()
  const controls = []

  for (const [index, control] of rawControls.entries()) {
    if (!control || typeof control !== 'object') {
      continue
    }

    const id = workflowPromptTemplateControlId(control.id || control.label, index)
    if (seenIds.has(id) || !rawTemplate.includes(`{${id}}`)) {
      continue
    }

    const rawType = typeof control.type === 'string' ? control.type : ''
    const type = ['editable', 'multi-select', 'single-select'].includes(rawType)
      ? rawType
      : 'editable'
    const label =
      typeof control.label === 'string' && control.label.trim()
        ? control.label.trim()
        : id.replace(/_/g, ' ')

    if (type === 'editable') {
      const value =
        typeof control.value === 'string' && control.value.trim()
          ? control.value.trim()
          : ''
      if (!value) {
        continue
      }
      controls.push({
        id,
        type,
        label,
        value,
        options: [],
        selected: [],
        addable: false,
      })
      seenIds.add(id)
      continue
    }

    const selected = uniqueStringList(control.selected, type === 'single-select' ? 1 : 8)
    const options = uniqueStringList([...(control.options ?? []), ...selected], 8)
    if (selected.length === 0 || options.length === 0) {
      continue
    }

    controls.push({
      id,
      type,
      label,
      value: '',
      options,
      selected,
      addable: type === 'multi-select' && Boolean(control.addable),
    })
    seenIds.add(id)
  }

  if (controls.length === 0) {
    return { template: '', controls: [] }
  }

  const allowedIds = new Set(controls.map((control) => control.id))
  const template = rawTemplate.replace(/\{([^}]+)\}/g, (match, rawId) => {
    const id = workflowPromptTemplateControlId(rawId, 0)
    return allowedIds.has(id) ? `{${id}}` : match
  })

  if (typeof prompt === 'string' && prompt.trim() && !template.trim()) {
    return { template: prompt.trim(), controls: [] }
  }

  return ensureWorkflowPromptTemplateGraphicSizeControl(
    ensureWorkflowPromptTemplateColumnControl(
      { template, controls },
      prompt,
      attachedToolNames,
    ),
    prompt,
    attachedToolNames,
  )
}

function buildWorkflowPromptTemplateFallback(prompt, attachedToolNames = []) {
  const slots = buildSimpleViewSlotsFallback(prompt, attachedToolNames)
  if (slots.length === 0) {
    return { template: '', controls: [] }
  }

  let template = prompt
  const controls = []

  slots
    .slice()
    .sort((left, right) => prompt.indexOf(right.text) - prompt.indexOf(left.text))
    .forEach((slot, index) => {
      const start = template.indexOf(slot.text)
      if (start === -1) {
        return
      }

      const id = workflowPromptTemplateControlId(slot.label, index)
      template = `${template.slice(0, start)}{${id}}${template.slice(start + slot.text.length)}`
      controls.unshift({
        id,
        type: 'editable',
        label: slot.label,
        value: slot.text,
        options: [],
        selected: [],
        addable: false,
      })
    })

  return { template, controls }
}

function sanitizeWorkflowPromptTemplateSuggestions(value, prompt) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.suggestions)) {
    return []
  }

  const promptLower = typeof prompt === 'string' ? prompt.toLowerCase() : ''
  const seen = new Set()

  return value.suggestions
    .map((suggestion, index) => {
      if (!suggestion || typeof suggestion !== 'object') {
        return null
      }

      const rawLabel = typeof suggestion.label === 'string' ? suggestion.label.trim() : ''
      const instruction =
        typeof suggestion.instruction === 'string' ? suggestion.instruction.trim() : ''
      if (!rawLabel || !instruction) {
        return null
      }

      const label = rawLabel.replace(/^\+\s*/, '').slice(0, 40)
      const normalizedLabel = label.toLowerCase()
      if (seen.has(normalizedLabel) || promptLower.includes(normalizedLabel)) {
        return null
      }

      seen.add(normalizedLabel)
      return {
        id: workflowPromptTemplateControlId(suggestion.id || label, index),
        label,
        instruction: instruction.slice(0, 240),
      }
    })
    .filter(Boolean)
    .slice(0, 6)
}

function mergeWorkflowPromptTemplateSuggestions(primary, secondary, maxItems = 6) {
  const seenLabels = new Set()
  const seenIds = new Set()
  const result = []

  for (const suggestion of [...primary, ...secondary]) {
    if (!suggestion?.label || !suggestion?.instruction) {
      continue
    }

    const labelSignature = suggestion.label.trim().toLowerCase()
    const idSignature = workflowPromptTemplateControlId(suggestion.id || suggestion.label, 0)
    if (
      !labelSignature ||
      !idSignature ||
      seenLabels.has(labelSignature) ||
      seenIds.has(idSignature)
    ) {
      continue
    }

    seenLabels.add(labelSignature)
    seenIds.add(idSignature)
    result.push(suggestion)
    if (result.length >= maxItems) {
      break
    }
  }

  return result
}

function buildWorkflowPromptTemplateContextSuggestions(prompt, services = []) {
  const suggestions = []

  if (promptUsesGraphicOutput(prompt, services) && !promptHasExplicitDimensions(prompt)) {
    suggestions.push({
      id: 'set_dimensions',
      label: 'set dimensions',
      instruction:
        'Add a platform size clause with a concrete default dimension preset for the generated graphic.',
    })
  }

  if (promptUsesSpreadsheetOutput(prompt, services) && !promptHasExplicitColumns(prompt)) {
    suggestions.push({
      id: 'specify_columns',
      label: 'specify columns',
      instruction:
        'Add a spreadsheet columns clause with a sensible default set of columns tailored to the task.',
    })
  }

  return suggestions
}

function buildWorkflowPromptTemplateSuggestionsFallback(prompt, services = []) {
  const lowerPrompt = typeof prompt === 'string' ? prompt.toLowerCase() : ''
  const candidates = [
    {
      id: 'budget_cap',
      label: 'add budget cap',
      instruction: 'Add a budget cap constraint with a concrete default value.',
      terms: ['budget', 'price', 'cost', '$', 'under '],
    },
    {
      id: 'source_preferences',
      label: 'choose sources',
      instruction: 'Add source preferences for where the research should come from.',
      terms: ['source', 'sources', 'reddit', 'reviews'],
    },
    {
      id: 'comparison_columns',
      label: 'specify columns',
      instruction: 'Add a requested set of output columns or comparison criteria.',
      terms: ['columns', 'spreadsheet', 'table fields'],
    },
    {
      id: 'location_filter',
      label: 'add location',
      instruction: 'Add a specific location or area filter.',
      terms: ['location', 'area', 'nearby', ' in '],
    },
    {
      id: 'time_window',
      label: 'set time window',
      instruction: 'Add a time window or date range constraint.',
      terms: ['time', 'date', 'today', 'tomorrow', 'week'],
    },
    {
      id: 'output_format',
      label: 'choose format',
      instruction: 'Add a requested output format for the final result.',
      terms: ['format', 'spreadsheet', 'brief', 'report', 'table'],
    },
  ]

  const genericSuggestions = candidates
    .filter((candidate) => !candidate.terms.some((term) => lowerPrompt.includes(term)))
    .slice(0, 4)
    .map(({ terms, ...candidate }) => candidate)

  return mergeWorkflowPromptTemplateSuggestions(
    buildWorkflowPromptTemplateContextSuggestions(prompt, services),
    genericSuggestions,
  )
}

function sanitizeAppliedWorkflowPromptResult(value, fallbackPrompt) {
  const prompt = value && typeof value.prompt === 'string' ? value.prompt.trim() : ''
  const label =
    value && typeof value.label === 'string'
      ? value.label.replace(/\s+/g, ' ').trim().split(/\s+/).slice(0, 5).join(' ')
      : ''
  const summary =
    value && typeof value.summary === 'string'
      ? value.summary.replace(/\s+/g, ' ').trim().slice(0, 80)
      : ''
  const outputFolderName = buildTaskOutputFolderName({
    outputFolderName:
      value && typeof value.outputFolderName === 'string' ? value.outputFolderName : '',
    label,
    prompt: prompt || fallbackPrompt,
  })

  return {
    prompt: prompt || fallbackPrompt,
    ...(label ? { label } : {}),
    ...(summary ? { summary } : {}),
    ...(outputFolderName ? { outputFolderName } : {}),
  }
}

function applyWorkflowPromptTemplateSuggestionDeterministically({
  prompt,
  suggestion,
  instruction,
  services = [],
}) {
  const combined = `${suggestion} ${instruction}`.toLowerCase()
  if (
    /\b(dimensions?|sizing|canvas size|platform size)\b/.test(combined) &&
    promptUsesGraphicOutput(prompt, services) &&
    !promptHasExplicitDimensions(prompt)
  ) {
    const preset = getDefaultWorkflowGraphicSizePreset(prompt)
    const basePrompt = prompt.replace(/[.\s]+$/g, '')
    return `${basePrompt} sized for ${formatWorkflowGraphicSizePreset(preset)}.`
  }

  if (
    !combined.includes('column') ||
    !promptUsesSpreadsheetOutput(prompt, services) ||
    promptHasExplicitColumns(prompt)
  ) {
    return ''
  }

  const columns = buildDefaultWorkflowSpreadsheetColumns(prompt)
  const basePrompt = prompt.replace(/[.\s]+$/g, '')
  return `${basePrompt} with columns: ${columns.join(', ')}.`
}

async function requestWorkflowSimpleView({ prompt, services = [], memoryContext }) {
  const normalizedMemoryContext = normalizeMemoryContext(memoryContext)
  const userMessage = buildWorkflowSimpleViewUserMessage({
    prompt,
    services,
    memoryContext,
  })
  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'canvas.simple-view',
    system: WORKFLOW_SIMPLE_VIEW_SYSTEM_PROMPT,
    user: userMessage,
    maxTokens: 500,
    responseSchema: WORKFLOW_SIMPLE_VIEW_RESPONSE_SCHEMA,
    metadata: {
      services,
      promptLength: prompt.length,
      hasMemory: Boolean(normalizedMemoryContext.effectiveText),
    },
  })
  const parsedJson = extractJsonObject(assistantText)
  const result = sanitizeSimpleViewResult(parsedJson, prompt, services)
  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'canvas.simple-view',
    output: {
      parsedJson,
      result,
    },
  })
  return result
}

async function requestWorkflowPromptTemplate({
  prompt,
  attachedToolNames = [],
  memoryContext,
}) {
  const normalizedMemoryContext = normalizeMemoryContext(memoryContext)
  const userMessage = buildWorkflowPromptTemplateUserMessage({
    prompt,
    attachedToolNames,
    memoryContext,
  })
  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'canvas.prompt-template',
    system: WORKFLOW_PROMPT_TEMPLATE_SYSTEM_PROMPT,
    user: userMessage,
    maxTokens: 1200,
    responseSchema: WORKFLOW_PROMPT_TEMPLATE_RESPONSE_SCHEMA,
    metadata: {
      attachedToolNames,
      promptLength: prompt.length,
      hasMemory: Boolean(normalizedMemoryContext.effectiveText),
    },
  })
  const parsedJson = extractJsonObject(assistantText)
  const result = sanitizeWorkflowPromptTemplateResult(
    parsedJson,
    prompt,
    attachedToolNames,
  )
  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'canvas.prompt-template',
    output: {
      parsedJson,
      result,
    },
  })
  return result
}

async function requestWorkflowPromptTemplateSuggestions({
  prompt,
  services = [],
  memoryContext,
}) {
  const normalizedMemoryContext = normalizeMemoryContext(memoryContext)
  const userMessage = buildWorkflowPromptTemplateSuggestionsUserMessage({
    prompt,
    services,
    memoryContext,
  })
  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'canvas.prompt-template-suggestions',
    system: WORKFLOW_PROMPT_TEMPLATE_SUGGESTIONS_SYSTEM_PROMPT,
    user: userMessage,
    maxTokens: 700,
    responseSchema: WORKFLOW_PROMPT_TEMPLATE_SUGGESTIONS_RESPONSE_SCHEMA,
    metadata: {
      services,
      promptLength: prompt.length,
      hasMemory: Boolean(normalizedMemoryContext.effectiveText),
    },
  })
  const parsedJson = extractJsonObject(assistantText)
  const suggestions = mergeWorkflowPromptTemplateSuggestions(
    buildWorkflowPromptTemplateContextSuggestions(prompt, services),
    sanitizeWorkflowPromptTemplateSuggestions(parsedJson, prompt),
  )
  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'canvas.prompt-template-suggestions',
    output: {
      parsedJson,
      suggestions,
    },
  })
  return suggestions
}

async function requestApplyWorkflowPromptTemplateSuggestion({
  prompt,
  suggestion,
  instruction,
  services = [],
  targetServices,
  targetFiles,
  memoryContext,
}) {
  const normalizedMemoryContext = normalizeMemoryContext(memoryContext)
  const userMessage = buildApplyWorkflowPromptTemplateSuggestionUserMessage({
    prompt,
    suggestion,
    instruction,
    services,
    targetServices,
    targetFiles,
    memoryContext,
  })
  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'canvas.prompt-template-apply',
    system: WORKFLOW_PROMPT_TEMPLATE_APPLY_SYSTEM_PROMPT,
    user: userMessage,
    maxTokens: 700,
    responseSchema: WORKFLOW_PROMPT_TEMPLATE_APPLY_RESPONSE_SCHEMA,
    metadata: {
      services,
      targetServices: Array.isArray(targetServices) ? targetServices : null,
      targetFiles: Array.isArray(targetFiles)
        ? targetFiles.map((file) => file.relativePath ?? file.fileName)
        : null,
      promptLength: prompt.length,
      suggestion,
      hasMemory: Boolean(normalizedMemoryContext.effectiveText),
    },
  })
  const parsedJson = extractJsonObject(assistantText)
  const result = sanitizeAppliedWorkflowPromptResult(parsedJson, prompt)
  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'canvas.prompt-template-apply',
    output: {
      parsedJson,
      result: {
        ...result,
        promptLength: result.prompt.length,
      },
    },
  })
  return result
}

async function requestThreadAppExtensionDraft({
  label,
  initialPrompt,
  currentPrompt,
  services = [],
  groups = [],
  turns = [],
  selectedApps = [],
  draftInstruction = '',
  memoryContext,
}) {
  const normalizedMemoryContext = normalizeMemoryContext(memoryContext)
  const userMessage = buildWorkflowThreadAppExtensionUserMessage({
    label,
    initialPrompt,
    currentPrompt,
    services,
    groups,
    turns,
    selectedApps,
    draftInstruction,
    memoryContext,
  })
  const selectedAppRequirements = getThreadAppExtensionRequirements(selectedApps)

  const metadata = {
    label,
    draftInstruction,
    selectedApps,
    selectedAppRequirements: selectedAppRequirements.map((requirement) => ({
      label: requirement.label,
      promptLine: requirement.promptLine,
    })),
    services,
    groups: groups.map((group) => ({
      id: group.id,
      name: group.name,
      toolCount: Array.isArray(group.tools) ? group.tools.length : 0,
    })),
    turnCount: turns.length,
    initialPromptLength: initialPrompt.length,
    currentPromptLength: currentPrompt.length,
    hasMemory: Boolean(normalizedMemoryContext.effectiveText),
    transcriptAssistantResponseCount: turns.filter((turn) =>
      Boolean(
        typeof turn?.assistantResponse === 'string' &&
          turn.assistantResponse.trim(),
      ),
    ).length,
  }

  try {
    const { requestId, assistantText } = await requestLoggedSuggestion({
      scope: 'thread.app-extension',
      system: WORKFLOW_THREAD_APP_EXTENSION_SYSTEM_PROMPT,
      user: userMessage,
      maxTokens: 360,
      responseSchema: WORKFLOW_THREAD_DRAFT_RESPONSE_SCHEMA,
      metadata,
    })
    const parsedJson = extractJsonObject(assistantText)
    const sanitizedPrompt = sanitizeWorkflowThreadDraftPrompt(parsedJson)
    const coverage = ensureThreadAppExtensionCoversSelectedApps(
      sanitizedPrompt,
      selectedApps,
    )

    logWorkflowLlmEvent('llm.response', {
      requestId,
      scope: 'thread.app-extension',
      assistantText,
      metadata: {
        selectedApps,
        assistantTextLength: assistantText.length,
      },
    })
    logWorkflowLlmEvent('llm.parsed', {
      requestId,
      scope: 'thread.app-extension',
      output: {
        parsedJson,
        sanitizedPrompt,
        finalPrompt: coverage.prompt,
        coverageAppended: coverage.appended,
        missingRequirements: coverage.missingRequirements.map((requirement) => ({
          label: requirement.label,
          followUp: requirement.followUp,
        })),
      },
    })

    return coverage.prompt
  } catch (error) {
    logWorkflowLlmEvent('llm.error', {
      scope: 'thread.app-extension',
      error,
      metadata,
    })
    throw error
  }
}

function sanitizeWorkflowThreadDraftPrompt(value) {
  if (!value || typeof value !== 'object' || !('prompt' in value)) {
    return ''
  }

  return typeof value.prompt === 'string' ? value.prompt.trim() : ''
}

/* ------------------------------------------------------------------ */
/*  Suggestion sanitization helpers                                   */
/* ------------------------------------------------------------------ */

const FILE_TYPE_GROUP_PREFERENCES = {
  spreadsheet: ['__builtin_sheets', '__builtin_svg', '__builtin_slides', '__builtin_html', '__builtin_web_search'],
  document: ['__builtin_web_search', '__builtin_html', '__builtin_slides', '__builtin_svg'],
  code: ['__builtin_html', '__builtin_svg', '__builtin_web_search'],
  generic: ['__builtin_web_search', '__builtin_html', '__builtin_slides'],
}

function uniqueGroupList(groups) {
  const seen = new Set()
  return groups.filter((group) => {
    if (!group || typeof group.id !== 'string' || seen.has(group.id)) {
      return false
    }
    seen.add(group.id)
    return true
  })
}

function classifyFileContext(fileContext) {
  const fileName = typeof fileContext?.fileName === 'string' ? fileContext.fileName.toLowerCase() : ''
  const mimeType = typeof fileContext?.mimeType === 'string' ? fileContext.mimeType.toLowerCase() : ''
  const ext = fileName.split('.').pop() || ''

  if (fileContext?.type === 'directory' || mimeType === 'inode/directory') {
    return 'generic'
  }

  if (['csv', 'tsv', 'xlsx', 'xls'].includes(ext)) {
    return 'spreadsheet'
  }

  if (
    ['md', 'markdown', 'txt', 'doc', 'docx', 'pdf', 'json', 'yaml', 'yml'].includes(ext) ||
    mimeType.includes('text/') ||
    mimeType.includes('json') ||
    mimeType.includes('pdf')
  ) {
    return 'document'
  }

  if (['js', 'ts', 'tsx', 'jsx', 'py', 'rb', 'java', 'go', 'rs', 'c', 'cpp', 'h'].includes(ext)) {
    return 'code'
  }

  return 'generic'
}

function resolvePreferredAvailableGroups(preferredIds, availableGroups, limit = 4) {
  const availableById = new Map(availableGroups.map((group) => [group.id, group]))
  const picked = []

  for (const groupId of preferredIds) {
    const group = availableById.get(groupId)
    if (!group || picked.some((candidate) => candidate.id === group.id)) {
      continue
    }
    picked.push(group)
    if (picked.length >= limit) {
      break
    }
  }

  return picked
}

function inferSuggestionAppIds({
  label,
  summary,
  prompt,
  selectedGroups,
  availableGroups,
  fileContexts,
}) {
  const text = `${label}\n${summary}\n${prompt}`.toLowerCase()
  const matchedGroups = availableGroups.filter((group) => {
    const name = typeof group?.name === 'string' ? group.name.trim().toLowerCase() : ''
    if (!name) {
      return false
    }

    if (group.id === '__builtin_pdf' && !doesPromptRequestPdfArtifact(text)) {
      return false
    }

    return text.includes(name)
  })

  if (matchedGroups.length > 0) {
    return uniqueGroupList(matchedGroups)
      .map((group) => group.id)
      .slice(0, WORKFLOW_SUGGESTION_APP_ID_LIMIT)
  }

  if (selectedGroups.length > 0) {
    return uniqueGroupList(selectedGroups)
      .map((group) => group.id)
      .slice(0, WORKFLOW_SUGGESTION_APP_ID_LIMIT)
  }

  if (fileContexts.length > 0) {
    const preferredIds = fileContexts.flatMap((fileContext) => {
      const kind = classifyFileContext(fileContext)
      return FILE_TYPE_GROUP_PREFERENCES[kind] ?? FILE_TYPE_GROUP_PREFERENCES.generic
    })
    const preferredGroups = resolvePreferredAvailableGroups(
      preferredIds,
      availableGroups,
      4,
    )

    if (preferredGroups.length > 0) {
      return preferredGroups.map((group) => group.id)
    }
  }

  return availableGroups.slice(0, 3).map((group) => group.id)
}

/* ------------------------------------------------------------------ */
/*  Refine suggestions (positive/negative signals)                    */
/* ------------------------------------------------------------------ */

function normalizeGuidanceHistory(guidanceHistory, guidance) {
  const normalizedHistory = Array.isArray(guidanceHistory)
    ? guidanceHistory
        .filter((entry) => entry && typeof entry === 'object')
        .map((entry) => ({
          source: entry.source === 'ambient' ? 'ambient' : 'text',
          text: typeof entry.text === 'string' ? entry.text.trim() : '',
        }))
        .filter((entry) => entry.text)
    : []

  if (typeof guidance === 'string' && guidance.trim()) {
    const latestGuidance = guidance.trim()
    const lastEntry = normalizedHistory[normalizedHistory.length - 1]
    if (!lastEntry || lastEntry.text !== latestGuidance) {
      normalizedHistory.push({ source: 'text', text: latestGuidance })
    }
  }

  return normalizedHistory
}

async function requestRefinedSuggestions({
  groups,
  availableGroups,
  fileContexts,
  workspaceContext,
  memoryContext,
  current,
  discarded,
  count,
  guidanceHistory,
  helperContextFiles,
  helperContextSkipped,
  helperContextSummary,
  helperContextTiming,
}) {
  const userMessage = buildRefineUserMessage({
    groups,
    availableGroups,
    fileContexts,
    workspaceContext,
    memoryContext,
    current,
    discarded,
    count,
    guidanceHistory,
  })
  const validAppIds = availableGroups.map((group) => group.id)

  const normalizedWorkspaceContext = normalizeWorkspaceContext(workspaceContext)
  const normalizedMemoryContext = normalizeMemoryContext(memoryContext)
  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'canvas.refine',
    system: REFINE_SYSTEM_PROMPT,
    user: userMessage,
    maxTokens: WORKFLOW_SUGGESTION_MAX_TOKENS,
    responseSchema: WORKFLOW_SUGGESTIONS_RESPONSE_SCHEMA,
    contextFiles: helperContextFiles,
    metadata: {
      selectedGroups: groups.map((group) => ({ id: group.id, name: group.name })),
      availableGroups: availableGroups.map((group) => ({ id: group.id, name: group.name })),
      selectedFiles: fileContexts.map((file) => file.relativePath),
      workspaceFiles: normalizedWorkspaceContext.files.map((file) => file.relativePath),
      attachedFiles: Array.isArray(helperContextFiles)
        ? helperContextFiles.map((file) => file.relativePath)
        : [],
      skippedFiles: Array.isArray(helperContextSkipped) ? helperContextSkipped : [],
      contextSummary: helperContextSummary ?? null,
      contextTiming: helperContextTiming ?? null,
      hasWorkspaceTree: Boolean(normalizedWorkspaceContext.tree),
      currentCount: current.length,
      discardedCount: discarded.length,
      requestedCount: count,
      hasGuidance: guidanceHistory.length > 0,
      guidanceHistoryCount: guidanceHistory.length,
      guidanceHistory,
      hasMemory: Boolean(normalizedMemoryContext.effectiveText),
    },
  })
  const parsedJson = extractJsonObject(assistantText)
  let suggestions = sanitizeSuggestions(parsedJson, {
    validAppIds,
    selectedGroups: groups,
    availableGroups,
    fileContexts:
      Array.isArray(fileContexts) && fileContexts.length > 0
        ? fileContexts
        : normalizedWorkspaceContext.files,
    eligibleFileContexts:
      Array.isArray(fileContexts) && fileContexts.length > 0
        ? fileContexts
        : normalizedWorkspaceContext.files,
  })
  if (Array.isArray(fileContexts) && fileContexts.length > 0) {
    suggestions = await repairMissingSuggestionFilePaths({
      suggestions,
      eligibleFileContexts: fileContexts,
      scope: 'canvas.refine',
      metadata: {
        parentRequestId: requestId,
        selectedFiles: fileContexts.map((file) => file.relativePath),
      },
    })
  }
  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'canvas.refine',
    output: {
      parsedJson,
      suggestions,
    },
  })
  return suggestions
}

export async function refineAppWorkflowSuggestions(input) {
  const {
    groups,
    availableGroups,
    fileContexts,
    workspaceContext,
    current,
    discarded,
    count,
    guidance,
    guidanceHistory,
    memoryContext,
    helperContextFiles,
    helperContextSkipped,
    helperContextSummary,
    helperContextTiming,
  } = input
  const normalizedAvailableGroups =
    Array.isArray(availableGroups) && availableGroups.length > 0
      ? uniqueGroupList(availableGroups)
      : uniqueGroupList(groups)
  const normalizedFileContexts = Array.isArray(fileContexts)
    ? fileContexts.filter((fileContext) => fileContext?.fileName)
    : []
  const normalizedWorkspaceContext = normalizeWorkspaceContext(workspaceContext)
  const normalizedGuidanceHistory = normalizeGuidanceHistory(guidanceHistory, guidance)
  const latestGuidance =
    normalizedGuidanceHistory[normalizedGuidanceHistory.length - 1]?.text ?? null

  if (DEBUG) {
    console.log('[app-workflows] refine request', {
      groups: groups.map((g) => g.name),
      availableGroups: normalizedAvailableGroups.map((g) => g.name),
      files: normalizedFileContexts.map((fileContext) => fileContext.fileName),
      workspaceFiles: normalizedWorkspaceContext.files.map((fileContext) => fileContext.fileName),
      currentCount: current.length,
      discardedCount: discarded.length,
      count,
      guidance: latestGuidance,
      guidanceHistory: normalizedGuidanceHistory,
    })
  }

  try {
    const suggestions = await requestRefinedSuggestions({
      groups,
      availableGroups: normalizedAvailableGroups,
      fileContexts: normalizedFileContexts,
      workspaceContext: normalizedWorkspaceContext,
      memoryContext,
      current,
      discarded,
      count,
      guidanceHistory: normalizedGuidanceHistory,
      helperContextFiles,
      helperContextSkipped,
      helperContextSummary,
      helperContextTiming,
    })

    if (suggestions && suggestions.length > 0) {
      if (DEBUG) {
        console.log('[app-workflows] refine ai', { count: suggestions.length })
      }
      return { source: 'ai', suggestions: suggestions.slice(0, count) }
    }
    throw new Error('The model returned no refined task suggestions.')
  } catch (error) {
    if (DEBUG) {
      console.log('[app-workflows] refine ai-error', {
        message: error instanceof Error ? error.message : String(error),
      })
    }
    throw error
  }
}

/* ------------------------------------------------------------------ */
/*  File-contextualized suggestions (file + app combo)                */
/* ------------------------------------------------------------------ */

async function requestFileContextSuggestions({
  selectedGroups,
  availableGroups,
  fileContexts,
  workspaceContext,
  memoryContext,
  guidanceHistory,
  helperContextFiles,
  helperContextSkipped,
  helperContextSummary,
  helperContextTiming,
}) {
  const normalizedGuidanceHistory = normalizeGuidanceHistory(guidanceHistory)
  const userMessage = buildFileContextUserMessage({
    selectedGroups,
    availableGroups,
    fileContexts,
    workspaceContext,
    memoryContext,
    guidanceHistory: normalizedGuidanceHistory,
  })
  const validAppIds = availableGroups.map((group) => group.id)
  const normalizedWorkspaceContext = normalizeWorkspaceContext(workspaceContext)
  const normalizedMemoryContext = normalizeMemoryContext(memoryContext)
  const inferenceFiles = [
    ...fileContexts,
    ...normalizedWorkspaceContext.files.filter(
      (workspaceFile) =>
        !fileContexts.some(
          (fileContext) => fileContext.relativePath === workspaceFile.relativePath,
        ),
    ),
  ]

  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'canvas.file-context',
    system: FILE_CONTEXT_SYSTEM_PROMPT,
    user: userMessage,
    maxTokens: WORKFLOW_SUGGESTION_MAX_TOKENS,
    responseSchema: WORKFLOW_SUGGESTIONS_RESPONSE_SCHEMA,
    contextFiles: helperContextFiles,
    metadata: {
      selectedGroups: selectedGroups.map((group) => ({ id: group.id, name: group.name })),
      availableGroups: availableGroups.map((group) => ({ id: group.id, name: group.name })),
      selectedFiles: fileContexts.map((file) => file.relativePath),
      workspaceFiles: normalizedWorkspaceContext.files.map((file) => file.relativePath),
      attachedFiles: Array.isArray(helperContextFiles)
        ? helperContextFiles.map((file) => file.relativePath)
        : [],
      skippedFiles: Array.isArray(helperContextSkipped) ? helperContextSkipped : [],
      contextSummary: helperContextSummary ?? null,
      contextTiming: helperContextTiming ?? null,
      hasWorkspaceTree: Boolean(normalizedWorkspaceContext.tree),
      hasMemory: Boolean(normalizedMemoryContext.effectiveText),
      hasGuidance: normalizedGuidanceHistory.length > 0,
      guidanceHistoryCount: normalizedGuidanceHistory.length,
      guidanceHistory: normalizedGuidanceHistory,
    },
  })
  const parsedJson = extractJsonObject(assistantText)
  let suggestions = sanitizeSuggestions(parsedJson, {
    validAppIds,
    selectedGroups,
    availableGroups,
    fileContexts: inferenceFiles,
    eligibleFileContexts: fileContexts,
  })
  suggestions = await repairMissingSuggestionFilePaths({
    suggestions,
    eligibleFileContexts: fileContexts,
    scope: 'canvas.file-context',
    metadata: {
      parentRequestId: requestId,
      selectedFiles: fileContexts.map((file) => file.relativePath),
    },
  })
  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'canvas.file-context',
    output: {
      parsedJson,
      suggestions,
    },
  })
  return suggestions
}

/* ------------------------------------------------------------------ */
/*  Main export                                                       */
/* ------------------------------------------------------------------ */

export async function generateAppWorkflowSuggestions(input) {
  const {
    groups,
    availableGroups,
    fileContext,
    fileContexts,
    workspaceContext,
    memoryContext,
    guidanceHistory,
    helperContextFiles,
    helperContextSkipped,
    helperContextSummary,
    helperContextTiming,
  } = input
  const selectedGroups = uniqueGroupList(Array.isArray(groups) ? groups : [])
  const normalizedAvailableGroups = uniqueGroupList(
    Array.isArray(availableGroups) && availableGroups.length > 0
      ? availableGroups
      : selectedGroups,
  )
  const normalizedFileContexts =
    Array.isArray(fileContexts) && fileContexts.length > 0
      ? fileContexts
      : fileContext && fileContext.fileName
        ? [fileContext]
        : []
  const normalizedWorkspaceContext = normalizeWorkspaceContext(workspaceContext)

  // File-contextualized: file + app combo
  if (normalizedFileContexts.length > 0) {
    if (DEBUG) {
      console.log('[app-workflows] file-context', {
        files: normalizedFileContexts.map((fileCtx) => fileCtx.fileName),
        workspaceFiles: normalizedWorkspaceContext.files.map((fileCtx) => fileCtx.fileName),
        groups:
          (selectedGroups.length > 0 ? selectedGroups : normalizedAvailableGroups.slice(0, 8)).map(
            (g) => g.name,
          ),
      })
    }

    try {
      const suggestions = await requestFileContextSuggestions(
        {
          selectedGroups,
          availableGroups: normalizedAvailableGroups,
          fileContexts: normalizedFileContexts,
          workspaceContext: normalizedWorkspaceContext,
          memoryContext,
          guidanceHistory,
          helperContextFiles,
          helperContextSkipped,
          helperContextSummary,
          helperContextTiming,
        },
      )

      if (suggestions && suggestions.length > 0) {
        if (DEBUG) {
          console.log('[app-workflows] file-context ai', { count: suggestions.length })
        }
        return { source: 'ai', suggestions }
      }
      throw new Error('The model returned no file-context task suggestions.')
    } catch (error) {
      if (DEBUG) {
        console.log('[app-workflows] file-context ai-error', {
          message: error instanceof Error ? error.message : String(error),
        })
      }
      throw error
    }
  }

  if (normalizedAvailableGroups.length === 0) {
    return { source: 'static', suggestions: [] }
  }

  const normalizedGuidanceHistory = normalizeGuidanceHistory(guidanceHistory)

  try {
    const suggestions = await requestSuggestions({
      selectedGroups,
      availableGroups: normalizedAvailableGroups,
      workspaceContext: normalizedWorkspaceContext,
      memoryContext,
      guidanceHistory: normalizedGuidanceHistory,
      helperContextFiles,
      helperContextSkipped,
      helperContextSummary,
      helperContextTiming,
    })

    if (suggestions && suggestions.length > 0) {
      if (DEBUG) {
        console.log('[app-workflows] ai', {
          groups: selectedGroups.map((g) => g.name),
          availableGroups: normalizedAvailableGroups.map((g) => g.name),
          count: suggestions.length,
        })
      }

      return { source: 'ai', suggestions }
    }
    throw new Error('The model returned no task suggestions.')
  } catch (error) {
    if (DEBUG) {
      console.log('[app-workflows] ai-error', {
        message: error instanceof Error ? error.message : String(error),
      })
    }
    throw error
  }
}

async function requestAmbientWorkflowSuggestions({
  selectedGroups,
  availableGroups,
  fileContexts,
  workspaceContext,
  memoryContext,
  current,
  discarded,
  count,
  guidanceHistory,
  helperContextFiles,
  helperContextSkipped,
  helperContextSummary,
  helperContextTiming,
}) {
  const normalizedWorkspaceContext = normalizeWorkspaceContext(workspaceContext, {
    fileLimit: 24,
  })
  const normalizedMemoryContext = normalizeMemoryContext(memoryContext)
  const normalizedGuidanceHistory = normalizeGuidanceHistory(guidanceHistory)
  const userMessage = buildAmbientSuggestionsUserMessage({
    selectedGroups,
    availableGroups,
    fileContexts,
    workspaceContext: normalizedWorkspaceContext,
    memoryContext,
    current,
    discarded,
    count,
    guidanceHistory: normalizedGuidanceHistory,
  })

  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'canvas.ambient-suggestions',
    system: WORKFLOW_AMBIENT_SUGGESTIONS_SYSTEM_PROMPT,
    user: userMessage,
    maxTokens: 1800,
    responseSchema: WORKFLOW_AMBIENT_SUGGESTIONS_RESPONSE_SCHEMA,
    contextFiles: helperContextFiles,
    metadata: {
      selectedGroups: selectedGroups.map((group) => ({ id: group.id, name: group.name })),
      availableGroups: availableGroups.map((group) => ({ id: group.id, name: group.name })),
      selectedFiles: fileContexts.map((file) => file.relativePath),
      workspaceFiles: normalizedWorkspaceContext.files.map((file) => file.relativePath),
      attachedFiles: Array.isArray(helperContextFiles)
        ? helperContextFiles.map((file) => file.relativePath)
        : [],
      skippedFiles: Array.isArray(helperContextSkipped) ? helperContextSkipped : [],
      contextSummary: helperContextSummary ?? null,
      contextTiming: helperContextTiming ?? null,
      hasWorkspaceTree: Boolean(normalizedWorkspaceContext.tree),
      hasMemory: Boolean(normalizedMemoryContext.effectiveText),
      hasGuidance: normalizedGuidanceHistory.length > 0,
      guidanceHistoryCount: normalizedGuidanceHistory.length,
      currentCount: current.length,
      discardedCount: discarded.length,
      requestedCount: count,
    },
  })
  const parsedJson = extractJsonObject(assistantText)
  const suggestions = sanitizeAmbientSuggestions(parsedJson, {
    count,
    validAppIds: availableGroups.map((group) => group.id),
    validFilePaths: [
      ...fileContexts.map((file) => file.relativePath),
      ...normalizedWorkspaceContext.files.map((file) => file.relativePath),
    ],
    selectedFilePaths: fileContexts.map((file) => file.relativePath),
    relevanceText: [
      ...normalizedGuidanceHistory.map((entry) => entry.text),
      ...current.map((suggestion) => `${suggestion.label ?? ''} ${suggestion.prompt ?? ''}`),
    ].join('\n'),
  })

  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'canvas.ambient-suggestions',
    output: {
      parsedJson,
      suggestions,
    },
  })

  return suggestions
}

export async function generateWorkflowAmbientSuggestions(input) {
  const selectedGroups = uniqueGroupList(Array.isArray(input?.groups) ? input.groups : [])
  const availableGroups = uniqueGroupList(
    Array.isArray(input?.availableGroups) && input.availableGroups.length > 0
      ? input.availableGroups
      : selectedGroups,
  )
  const fileContexts = Array.isArray(input?.fileContexts)
    ? input.fileContexts.filter((fileContext) => fileContext?.fileName)
    : []
  const workspaceContext = normalizeWorkspaceContext(input?.workspaceContext, {
    fileLimit: 24,
  })
  const normalizedMemoryContext = normalizeMemoryContext(input?.memoryContext)
  const current = Array.isArray(input?.current) ? input.current : []
  const discarded = Array.isArray(input?.discarded) ? input.discarded : []
  const count =
    typeof input?.count === 'number' && Number.isFinite(input.count)
      ? Math.max(2, Math.min(WORKFLOW_AMBIENT_SUGGESTION_COUNT, Math.round(input.count)))
      : WORKFLOW_AMBIENT_SUGGESTION_COUNT
  const guidanceHistory = normalizeGuidanceHistory(input?.guidanceHistory)

  try {
    const suggestions = await requestAmbientWorkflowSuggestions({
      selectedGroups,
      availableGroups,
      fileContexts,
      workspaceContext,
      memoryContext: input?.memoryContext,
      current,
      discarded,
      count,
      guidanceHistory,
      helperContextFiles: input?.helperContextFiles,
      helperContextSkipped: input?.helperContextSkipped,
      helperContextSummary: input?.helperContextSummary,
      helperContextTiming: input?.helperContextTiming,
    })

    if (suggestions.length > 0) {
      return { source: 'ai', suggestions }
    }
    throw new Error('The model returned no ambient task suggestions.')
  } catch (error) {
    if (DEBUG) {
      console.log('[app-workflows] ambient ai-error', {
        message: error instanceof Error ? error.message : String(error),
      })
    }

    return {
      source: 'fallback',
      suggestions: sanitizeAmbientSuggestions(
        {
          suggestions: buildAmbientSuggestionsFallback({
            selectedGroups,
            fileContexts,
            guidanceHistory,
            count,
            memoryContext: normalizedMemoryContext,
          }),
        },
        { count },
      ),
    }
  }
}

function sanitizeToolbarTooltipDescriptions(value, groups) {
  const validGroupIds = new Set(groups.map((group) => group.id))
  const parsedDescriptions =
    value && typeof value === 'object' && Array.isArray(value.descriptions)
      ? value.descriptions
      : []
  const descriptions = {}

  for (const item of parsedDescriptions) {
    if (!item || typeof item !== 'object') {
      continue
    }

    const groupId = typeof item.groupId === 'string' ? item.groupId.trim() : ''
    if (!validGroupIds.has(groupId) || descriptions[groupId]) {
      continue
    }

    const description =
      typeof item.description === 'string'
        ? item.description.trim().replace(/\s+/g, ' ')
        : ''
    if (!description) {
      continue
    }

    descriptions[groupId] = description
      .replace(/[.,;:!?]+$/g, '')
      .split(/\s+/)
      .slice(0, 8)
      .join(' ')
  }

  return descriptions
}

export async function generateWorkflowToolbarTooltips(input) {
  const groups = uniqueGroupList(Array.isArray(input?.groups) ? input.groups : [])
    .filter((group) => group?.id && group?.name)
  const current = Array.isArray(input?.current) ? input.current : []
  const guidanceHistory = normalizeGuidanceHistory(input?.guidanceHistory)

  if (groups.length === 0) {
    return { source: 'fallback', descriptions: {} }
  }

  try {
    const { requestId, assistantText } = await requestLoggedSuggestion({
      scope: 'canvas.toolbar-tooltips',
      system: WORKFLOW_TOOLBAR_TOOLTIP_SYSTEM_PROMPT,
      user: buildToolbarTooltipUserMessage({
        groups,
        current,
        guidanceHistory,
      }),
      maxTokens: 900,
      responseSchema: WORKFLOW_TOOLBAR_TOOLTIP_RESPONSE_SCHEMA,
      metadata: {
        groups: groups.map((group) => ({ id: group.id, name: group.name })),
        currentCount: current.length,
        guidanceHistoryCount: guidanceHistory.length,
      },
    })
    const parsedJson = extractJsonObject(assistantText)
    const descriptions = sanitizeToolbarTooltipDescriptions(parsedJson, groups)
    logWorkflowLlmEvent('llm.parsed', {
      requestId,
      scope: 'canvas.toolbar-tooltips',
      output: {
        parsedJson,
        descriptions,
      },
    })

    if (Object.keys(descriptions).length > 0) {
      return { source: 'ai', descriptions }
    }
  } catch (error) {
    if (DEBUG) {
      console.log('[app-workflows] toolbar tooltips error', {
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return { source: 'fallback', descriptions: {} }
}

export async function detectAppWorkflowInputs(input) {
  const prompt = typeof input?.prompt === 'string' ? input.prompt.trim() : ''
  const services = Array.isArray(input?.services)
    ? input.services.filter((service) => typeof service === 'string' && service.trim())
    : []
  const groups = normalizeWorkflowCapabilityGroups(input?.groups)
  const memoryContext = input?.memoryContext

  if (!prompt) {
    return { source: 'fallback', inputs: [] }
  }

  try {
    const inputs = await requestDetectedInputs({ prompt, services, groups, memoryContext })

    if (inputs) {
      if (DEBUG) {
        console.log('[app-workflows] input-detect ai', {
          services,
          groups: groups.map((group) => group.name),
          count: inputs.length,
        })
      }

      return { source: 'ai', inputs }
    }
  } catch (error) {
    if (DEBUG) {
      console.log('[app-workflows] input-detect ai-error', {
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return { source: 'fallback', inputs: [] }
}

export async function detectAppWorkflowPromptKeywords(input) {
  const prompt = typeof input?.prompt === 'string' ? input.prompt.trim() : ''
  const services = Array.isArray(input?.services)
    ? input.services.filter((service) => typeof service === 'string' && service.trim())
    : []
  const groups = normalizeWorkflowCapabilityGroups(input?.groups)
  const memoryContext = input?.memoryContext

  if (!prompt) {
    return { source: 'fallback', keywords: [] }
  }

  try {
    const keywords = await requestPromptKeywords({
      prompt,
      services,
      groups,
      memoryContext,
    })

    if (keywords) {
      if (DEBUG) {
        console.log('[app-workflows] prompt-keywords ai', {
          services,
          groups: groups.map((group) => group.name),
          count: keywords.length,
        })
      }

      return { source: 'ai', keywords }
    }
  } catch (error) {
    if (DEBUG) {
      console.log('[app-workflows] prompt-keywords ai-error', {
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return { source: 'fallback', keywords: [] }
}

export async function generateWorkflowSimpleView(input) {
  const prompt = typeof input?.prompt === 'string' ? input.prompt.trim() : ''
  const services = Array.isArray(input?.services)
    ? input.services.filter((service) => typeof service === 'string' && service.trim())
    : []
  const memoryContext = input?.memoryContext

  if (!prompt) {
    return { source: 'fallback', summary: '', slots: [] }
  }

  try {
    const result = await requestWorkflowSimpleView({ prompt, services, memoryContext })
    if (result.summary || result.slots.length > 0) {
      if (DEBUG) {
        console.log('[app-workflows] simple-view ai', {
          services,
          summaryLength: result.summary.length,
          slotCount: result.slots.length,
        })
      }
      return { source: 'ai', ...result }
    }
  } catch (error) {
    if (DEBUG) {
      console.log('[app-workflows] simple-view ai-error', {
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return {
    source: 'fallback',
    summary: buildSimpleViewSummaryFallback(prompt),
    slots: buildSimpleViewSlotsFallback(prompt, services),
  }
}

export async function generateWorkflowPromptTemplate(input) {
  const prompt = typeof input?.prompt === 'string' ? input.prompt.trim() : ''
  const attachedToolNames = Array.isArray(input?.attachedToolNames)
    ? input.attachedToolNames.filter(
        (toolName) => typeof toolName === 'string' && toolName.trim(),
      )
    : []
  const memoryContext = input?.memoryContext

  if (!prompt) {
    return { source: 'fallback', template: '', controls: [] }
  }

  try {
    const result = await requestWorkflowPromptTemplate({
      prompt,
      attachedToolNames,
      memoryContext,
    })
    if (result.template && result.controls.length > 0) {
      if (DEBUG) {
        console.log('[app-workflows] prompt-template ai', {
          attachedToolNames,
          templateLength: result.template.length,
          controlCount: result.controls.length,
        })
      }
      return { source: 'ai', ...result }
    }
  } catch (error) {
    if (DEBUG) {
      console.log('[app-workflows] prompt-template ai-error', {
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return {
    source: 'fallback',
    ...buildWorkflowPromptTemplateFallback(prompt, attachedToolNames),
  }
}

export async function generateWorkflowPromptTemplateSuggestions(input) {
  const prompt = typeof input?.prompt === 'string' ? input.prompt.trim() : ''
  const services = Array.isArray(input?.services)
    ? input.services.filter((service) => typeof service === 'string' && service.trim())
    : []
  const memoryContext = input?.memoryContext

  if (!prompt) {
    return { source: 'fallback', suggestions: [] }
  }

  try {
    const suggestions = await requestWorkflowPromptTemplateSuggestions({
      prompt,
      services,
      memoryContext,
    })
    if (suggestions.length > 0) {
      if (DEBUG) {
        console.log('[app-workflows] prompt-template-suggestions ai', {
          services,
          count: suggestions.length,
        })
      }
      return { source: 'ai', suggestions }
    }
  } catch (error) {
    if (DEBUG) {
      console.log('[app-workflows] prompt-template-suggestions ai-error', {
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return {
    source: 'fallback',
    suggestions: buildWorkflowPromptTemplateSuggestionsFallback(prompt, services),
  }
}

export async function applyWorkflowPromptTemplateSuggestion(input) {
  const prompt = typeof input?.prompt === 'string' ? input.prompt.trim() : ''
  const suggestion = typeof input?.suggestion === 'string' ? input.suggestion.trim() : ''
  const instruction = typeof input?.instruction === 'string' ? input.instruction.trim() : ''
  const services = Array.isArray(input?.services)
    ? input.services.filter((service) => typeof service === 'string' && service.trim())
    : []
  const memoryContext = input?.memoryContext
  const hasTargetServices = Array.isArray(input?.targetServices)
  const hasTargetFiles = Array.isArray(input?.targetFiles)
  const targetServices = hasTargetServices
    ? input.targetServices.filter((service) => typeof service === 'string' && service.trim())
    : undefined
  const targetFiles = hasTargetFiles
    ? input.targetFiles
        .filter((file) => file && typeof file.fileName === 'string' && file.fileName.trim())
        .map((file) => ({
          fileName: file.fileName.trim(),
          relativePath:
            typeof file.relativePath === 'string' && file.relativePath.trim()
              ? file.relativePath.trim()
              : file.fileName.trim(),
          type: file.type,
          mimeType: file.mimeType,
          size: file.size,
        }))
    : undefined
  const hasTargetContext = hasTargetServices || hasTargetFiles

  if (!prompt || (!suggestion && !instruction && !hasTargetContext)) {
    return { source: 'fallback', prompt }
  }

  const deterministicPrompt = applyWorkflowPromptTemplateSuggestionDeterministically({
    prompt,
    suggestion,
    instruction,
    services,
  })
  if (deterministicPrompt) {
    return { source: 'deterministic', prompt: deterministicPrompt }
  }

  try {
    const result = await requestApplyWorkflowPromptTemplateSuggestion({
      prompt,
      suggestion,
      instruction,
      services,
      targetServices,
      targetFiles,
      memoryContext,
    })
    if (result.prompt && result.prompt !== prompt) {
      if (DEBUG) {
        console.log('[app-workflows] prompt-template-apply ai', {
          services,
          targetServices,
          targetFiles: targetFiles?.map((file) => file.relativePath),
          suggestion,
          promptLength: result.prompt.length,
          label: result.label,
        })
      }
      return { source: 'ai', ...result }
    }
  } catch (error) {
    if (DEBUG) {
      console.log('[app-workflows] prompt-template-apply ai-error', {
        message: error instanceof Error ? error.message : String(error),
      })
    }
    if (hasTargetContext) {
      throw error
    }
  }

  if (hasTargetContext) {
    return { source: 'fallback', prompt }
  }

  const fallbackInstruction = instruction || suggestion
  return {
    source: 'fallback',
    prompt: `${prompt.replace(/\s+$/, '')}, ${fallbackInstruction.replace(/\.$/, '')}.`,
  }
}

export async function draftWorkflowThreadAppExtension(input) {
  const initialPrompt = typeof input?.initialPrompt === 'string' ? input.initialPrompt.trim() : ''
  const currentPrompt = typeof input?.currentPrompt === 'string' ? input.currentPrompt.trim() : ''
  const label = typeof input?.label === 'string' ? input.label.trim() : ''
  const draftInstruction =
    typeof input?.draftInstruction === 'string' ? input.draftInstruction.trim() : ''
  const services = Array.isArray(input?.services)
    ? input.services.filter((service) => typeof service === 'string' && service.trim())
    : []
  const groups = normalizeWorkflowCapabilityGroups(input?.groups)
  const memoryContext = input?.memoryContext
  const selectedApps = Array.isArray(input?.selectedApps)
    ? input.selectedApps
        .filter((app) => app && typeof app === 'object')
        .map((app) => ({
          id: typeof app.id === 'string' ? app.id : '',
          name: typeof app.name === 'string' ? app.name : '',
        }))
        .filter((app) => app.name.trim())
    : []
  const turns = Array.isArray(input?.turns)
    ? input.turns
        .filter((turn) => turn && typeof turn === 'object' && typeof turn.prompt === 'string')
        .map((turn) => ({
          prompt: turn.prompt,
          assistantResponse:
            typeof turn.assistantResponse === 'string' ? turn.assistantResponse : '',
        }))
    : []

  if (!initialPrompt && !currentPrompt) {
    return { source: 'fallback', prompt: '' }
  }

  try {
    const prompt = await requestThreadAppExtensionDraft({
      label,
      initialPrompt,
      currentPrompt,
      services,
      groups,
      turns,
      selectedApps,
      draftInstruction,
      memoryContext,
    })

    if (prompt) {
      if (DEBUG) {
        console.log('[app-workflows] thread app-extension llm', {
          turns: turns.length,
          groups: groups.map((group) => group.name),
          selectedApps: selectedApps.map((app) => app.name),
          hasDraftInstruction: Boolean(draftInstruction),
        })
      }
      return { source: 'llm', prompt: rewriteBuiltinToolNamesInPrompt(prompt, groups) }
    }
  } catch (error) {
    if (DEBUG) {
      console.log('[app-workflows] thread app-extension llm-error', {
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  const fallbackPrompt = buildThreadAppExtensionFallback({ selectedApps })

  return { source: 'fallback', prompt: rewriteBuiltinToolNamesInPrompt(fallbackPrompt, groups) }
}
