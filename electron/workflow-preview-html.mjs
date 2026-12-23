import {
  logWorkflowLlmEvent,
  requestLoggedSuggestion,
} from './workflow-llm-logging.mjs'
import {
  appendWorkflowPreviewOutputContractContextFile,
  buildMemoryContextSection,
  buildWorkflowPreviewUserMessage,
  normalizeWorkspaceContext,
  uniqueGroupList,
  WORKFLOW_PREVIEW_SYSTEM_PROMPT,
} from './workflow-preview-html-prompt.mjs'
import {
  extractHtmlDocument,
  parseWorkflowPreviewEditResponse,
  stripCodeFences,
} from './workflow-preview-html-parser.mjs'
import {
  WORKFLOW_PREVIEW_ACTIONS_SYSTEM_PROMPT,
  WORKFLOW_PREVIEW_EDIT_SYSTEM_PROMPT,
  WORKFLOW_PREVIEW_FALLBACK_ACTIONS,
  buildWorkflowPreviewActionsUserMessage,
  buildWorkflowPreviewEditUserMessage,
  buildWorkflowPreviewMalformedRetryUserMessage,
} from './prompts/workflow-preview-html-edit-prompts.mjs'

const DEBUG = process.env.MARBLE_DEBUG_APP_WORKFLOWS === '1'
const WORKFLOW_PREVIEW_HTML_MAX_MALFORMED_ATTEMPTS = 2
const WORKFLOW_PREVIEW_ACTIONS_RESPONSE_SCHEMA = {
  type: 'array',
  maxItems: 5,
  items: {
    type: 'object',
    properties: {
      label: { type: 'string' },
      prompt: { type: 'string' },
      type: { type: 'string', enum: ['quick', 'custom'] },
    },
    required: ['label', 'prompt', 'type'],
    propertyOrdering: ['label', 'prompt', 'type'],
  },
}

function parseJsonArray(rawText) {
  const stripped = stripCodeFences(rawText)
  if (!stripped) {
    return []
  }

  try {
    const parsed = JSON.parse(stripped)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    const arrayMatch = stripped.match(/\[[\s\S]*\]/)
    if (!arrayMatch) {
      return []
    }

    try {
      const parsed = JSON.parse(arrayMatch[0])
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
}

function sanitizeWorkflowPreviewActionLabel(value) {
  const normalized = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
  if (!normalized) {
    return ''
  }

  if (normalized.length <= 40) {
    return normalized
  }

  const clipped = normalized.slice(0, 40)
  const boundary = clipped.lastIndexOf(' ')
  const truncated = boundary >= 16 ? clipped.slice(0, boundary) : clipped
  return `${truncated.trimEnd()}...`
}

function classifyHtmlExtraction(rawText) {
  const stripped = stripCodeFences(rawText)
  if (!stripped) {
    return 'empty'
  }

  if (/<!doctype html[\s\S]*<\/html>/i.test(stripped)) {
    return 'full-document'
  }

  if (/<html[\s\S]*<\/html>/i.test(stripped)) {
    return 'html-element'
  }

  if (/^</.test(stripped)) {
    return 'wrapped-fragment'
  }

  return 'non-html'
}

function sanitizeWorkflowPreviewActions(rawText) {
  return parseJsonArray(rawText)
    .map((item) => {
      if (!item || typeof item !== 'object') {
        return null
      }

      const label = sanitizeWorkflowPreviewActionLabel(item.label)
      const prompt =
        typeof item.prompt === 'string' ? item.prompt.trim().slice(0, 240) : ''
      const type = item.type === 'custom' ? 'custom' : 'quick'

      if (!label || !prompt) {
        return null
      }

      return { label, prompt, type }
    })
    .filter(Boolean)
    .slice(0, 5)
}

export async function generateWorkflowPreviewHtml(input) {
  const workflow =
    input?.workflow && typeof input.workflow === 'object' ? input.workflow : null
  const groups = Array.isArray(input?.groups) ? uniqueGroupList(input.groups) : []
  const fileContexts = Array.isArray(input?.fileContexts)
    ? input.fileContexts.filter((fileContext) => fileContext?.fileName)
    : []
  const workspaceContext = normalizeWorkspaceContext(input?.workspaceContext)
  const memoryContext =
    input?.memoryContext && typeof input.memoryContext === 'object'
      ? input.memoryContext
      : null
  const helperContextFiles = Array.isArray(input?.helperContextFiles)
    ? input.helperContextFiles
    : []
  const helperContextSkipped = Array.isArray(input?.helperContextSkipped)
    ? input.helperContextSkipped
    : []
  const helperContextSummary =
    input?.helperContextSummary && typeof input.helperContextSummary === 'object'
      ? input.helperContextSummary
      : null
  const helperContextTiming =
    input?.helperContextTiming && typeof input.helperContextTiming === 'object'
      ? input.helperContextTiming
      : null

  if (!workflow?.label || !workflow?.prompt) {
    throw new Error('Task preview requires a task label and prompt.')
  }

  try {
    const userMessage = buildWorkflowPreviewUserMessage({
      workflow,
      groups,
      fileContexts,
      workspaceContext,
      memoryContext,
    })
    const requestContextFiles =
      appendWorkflowPreviewOutputContractContextFile(helperContextFiles)
    const requestSourceContextFiles = requestContextFiles.filter(
      (file) => file?.fileName !== 'marble-preview-output-contract.txt',
    )
    const baseMetadata = {
      workflow: {
        label: workflow.label,
        prompt: workflow.prompt,
        appIds: workflow.appIds,
      },
      groups: groups.map((group) => ({ id: group.id, name: group.name })),
      selectedFiles: fileContexts.map((file) => file.relativePath),
      workspaceFiles: workspaceContext.files.map((file) => file.relativePath),
      hasMarbleMemory: Boolean(buildMemoryContextSection(memoryContext)),
      attachedFiles: requestSourceContextFiles.map((file) => file.relativePath),
      previewContextDroppedForContract: Math.max(
        0,
        helperContextFiles.length - requestSourceContextFiles.length,
      ),
      skippedFiles: helperContextSkipped,
      contextSummary: helperContextSummary,
      contextTiming: helperContextTiming,
      hasWorkspaceTree: Boolean(workspaceContext.tree),
    }
    const requestWorkflowPreviewHtml =
      typeof input?.requestWorkflowPreviewHtml === 'function'
        ? input.requestWorkflowPreviewHtml
        : requestLoggedSuggestion

    for (
      let attemptIndex = 0;
      attemptIndex < WORKFLOW_PREVIEW_HTML_MAX_MALFORMED_ATTEMPTS;
      attemptIndex += 1
    ) {
      const retryingMalformedOutput = attemptIndex > 0
      const { requestId, assistantText, response } = await requestWorkflowPreviewHtml({
        scope: 'canvas.preview-html',
        system: WORKFLOW_PREVIEW_SYSTEM_PROMPT,
        user: retryingMalformedOutput
          ? buildWorkflowPreviewMalformedRetryUserMessage(userMessage)
          : userMessage,
        jsonMode: false,
        contextFiles: requestContextFiles,
        metadata: {
          ...baseMetadata,
          retryingMalformedOutput,
          attempt: attemptIndex + 1,
        },
      })
      const extractionKind = classifyHtmlExtraction(assistantText)
      const html = extractHtmlDocument(assistantText)
      logWorkflowLlmEvent('llm.parsed', {
        requestId,
        scope: 'canvas.preview-html',
        output: {
          extractionKind,
          html,
          htmlLength: html.length,
          hasClosingHtmlTag: /<\/html>/i.test(assistantText),
          hasClosingBodyTag: /<\/body>/i.test(assistantText),
          retryingMalformedOutput,
          attempt: attemptIndex + 1,
        },
      })

      if (DEBUG) {
        console.log('[app-workflows] preview ai-response', {
          workflow: workflow.label,
          responseModel: response.model,
          finishReason: response.finishReason,
          usageMetadata: response.usageMetadata,
          assistantChars: assistantText.length,
          extractionKind,
          extractedChars: html.length,
          hasClosingHtmlTag: /<\/html>/i.test(assistantText),
          hasClosingBodyTag: /<\/body>/i.test(assistantText),
          previewStart: assistantText.slice(0, 180),
          previewEnd: assistantText.slice(-180),
          retryingMalformedOutput,
          attempt: attemptIndex + 1,
        })
      }
      if (html) {
        return { source: 'ai', html }
      }

      if (attemptIndex < WORKFLOW_PREVIEW_HTML_MAX_MALFORMED_ATTEMPTS - 1) {
        logWorkflowLlmEvent('llm.malformed-retry', {
          requestId,
          scope: 'canvas.preview-html',
          output: {
            extractionKind,
            assistantTextLength: assistantText.length,
            hasClosingHtmlTag: /<\/html>/i.test(assistantText),
            hasClosingBodyTag: /<\/body>/i.test(assistantText),
          },
          nextAttempt: attemptIndex + 2,
        })
      }
    }
    throw new Error('The model returned no extractable task preview HTML.')
  } catch (error) {
    if (DEBUG) {
      console.log('[app-workflows] preview ai-error', {
        message: error instanceof Error ? error.message : String(error),
      })
    }
    throw error
  }
}

export async function suggestWorkflowPreviewActions(input) {
  const workflow =
    input?.workflow && typeof input.workflow === 'object' ? input.workflow : null
  const target =
    input?.target && typeof input.target === 'object' ? input.target : null
  const groups = Array.isArray(input?.groups) ? uniqueGroupList(input.groups) : []
  const fileContexts = Array.isArray(input?.fileContexts)
    ? input.fileContexts.filter((fileContext) => fileContext?.fileName)
    : []
  const workspaceContext = normalizeWorkspaceContext(input?.workspaceContext)

  if (!workflow?.label || !workflow?.prompt || !target?.tagName || !target.outerHTML) {
    throw new Error('Task preview actions require task and selected target.')
  }

  try {
    const { assistantText, response } = await requestLoggedSuggestion({
      scope: 'canvas.preview-actions',
      system: WORKFLOW_PREVIEW_ACTIONS_SYSTEM_PROMPT,
      user: buildWorkflowPreviewActionsUserMessage({
        workflow,
        target,
        groups,
        fileContexts,
        workspaceContext,
      }),
      maxTokens: 700,
      jsonMode: true,
      responseSchema: WORKFLOW_PREVIEW_ACTIONS_RESPONSE_SCHEMA,
      metadata: {
        workflow: workflow.label,
        targetTag: target.tagName,
        selectedFiles: fileContexts.map((file) => file.relativePath),
        workspaceFiles: workspaceContext.files.map((file) => file.relativePath),
        hasWorkspaceTree: Boolean(workspaceContext.tree),
      },
    })

    const actions = sanitizeWorkflowPreviewActions(assistantText)

    if (DEBUG) {
      console.log('[app-workflows] preview actions', {
        workflow: workflow.label,
        responseModel: response.model,
        finishReason: response.finishReason,
        usageMetadata: response.usageMetadata,
        responseChars: assistantText.length,
        actionsCount: actions.length,
        targetTag: target.tagName,
      })
    }

    if (actions.length > 0) {
      return { source: 'ai', actions }
    }
  } catch (error) {
    if (DEBUG) {
      console.log('[app-workflows] preview actions error', {
        workflow: workflow.label,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return {
    source: 'fallback',
    actions: WORKFLOW_PREVIEW_FALLBACK_ACTIONS.map((action) => ({ ...action })),
  }
}

export async function editWorkflowPreviewElement(input) {
  const workflow =
    input?.workflow && typeof input.workflow === 'object' ? input.workflow : null
  const target =
    input?.target && typeof input.target === 'object' ? input.target : null
  const instruction =
    typeof input?.instruction === 'string' ? input.instruction.trim() : ''
  const currentHtml =
    typeof input?.currentHtml === 'string' ? input.currentHtml.trim() : ''
  const groups = Array.isArray(input?.groups) ? uniqueGroupList(input.groups) : []
  const fileContexts = Array.isArray(input?.fileContexts)
    ? input.fileContexts.filter((fileContext) => fileContext?.fileName)
    : []
  const workspaceContext = normalizeWorkspaceContext(input?.workspaceContext)
  const forceScope = input?.forceScope === 'preview' ? 'preview' : undefined

  if (
    !workflow?.label ||
    !workflow?.prompt ||
    !instruction ||
    !currentHtml ||
    !target?.tagName ||
    !target.outerHTML
  ) {
    throw new Error('Task preview element edit requires task, instruction, current HTML, and target.')
  }

  try {
    const { assistantText, response } = await requestLoggedSuggestion({
      scope: 'canvas.preview-edit',
      system: WORKFLOW_PREVIEW_EDIT_SYSTEM_PROMPT,
      user: buildWorkflowPreviewEditUserMessage({
        workflow,
        instruction,
        target,
        currentHtml,
        groups,
        fileContexts,
        workspaceContext,
        forceScope,
      }),
      jsonMode: false,
      metadata: {
        workflow: workflow.label,
        targetTag: target.tagName,
        selectedFiles: fileContexts.map((file) => file.relativePath),
        workspaceFiles: workspaceContext.files.map((file) => file.relativePath),
        hasWorkspaceTree: Boolean(workspaceContext.tree),
        forceScope: forceScope ?? null,
      },
    })

    const result = parseWorkflowPreviewEditResponse(assistantText, currentHtml, target)

    if (forceScope === 'preview' && result.scope !== 'preview') {
      throw new Error('The model did not return a full preview edit.')
    }

    if (DEBUG) {
      console.log('[app-workflows] preview element-edit', {
        workflow: workflow.label,
        instruction,
        responseModel: response.model,
        finishReason: response.finishReason,
        usageMetadata: response.usageMetadata,
        responseChars: assistantText.length,
        replacementChars: result.html.length,
        scope: result.scope,
        targetTag: target.tagName,
      })
    }

    if (result.scope === 'remove' || result.html.trim()) {
      return { source: 'ai', scope: result.scope, html: result.html }
    }
  } catch (error) {
    if (DEBUG) {
      console.log('[app-workflows] preview element-edit error', {
        workflow: workflow.label,
        instruction,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return {
    source: 'fallback',
    scope: 'element',
    html: target.outerHTML,
  }
}
