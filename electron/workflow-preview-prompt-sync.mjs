import { buildMemoryContextSection } from './marble-memory-prompt.mjs'
import { requestLoggedSuggestion } from './workflow-llm-logging.mjs'
import {
  WORKFLOW_PREVIEW_PROMPT_SYNC_SYSTEM_PROMPT,
  buildPromptSyncUserMessage,
} from './prompts/workflow-preview-prompt-sync-prompts.mjs'

const DEBUG = process.env.MARBLE_DEBUG_APP_WORKFLOWS === '1'

function sanitizePromptResult(rawText, fallbackPrompt) {
  if (typeof rawText !== 'string') {
    return fallbackPrompt
  }

  const stripped = rawText
    .replace(/```(?:json|text)?\s*/gi, '')
    .replace(/```/g, '')
    .trim()

  if (!stripped) {
    return fallbackPrompt
  }

  const promptFieldMatch = stripped.match(/"prompt"\s*:\s*"([\s\S]*?)"\s*\}?$/i)
  if (promptFieldMatch) {
    const unescaped = promptFieldMatch[1]
      .replace(/\\"/g, '"')
      .replace(/\\n/g, ' ')
      .trim()
    return unescaped || fallbackPrompt
  }

  return stripped
}

export async function syncWorkflowPreviewPrompt(input) {
  const workflow =
    input?.workflow && typeof input.workflow === 'object' ? input.workflow : null
  const currentPrompt =
    typeof input?.currentPrompt === 'string' ? input.currentPrompt.trim() : ''
  const previewHtml =
    typeof input?.previewHtml === 'string' ? input.previewHtml.trim() : ''
  const editHistory = Array.isArray(input?.editHistory)
    ? input.editHistory.filter((edit) => edit?.instruction && edit?.targetTag)
    : []
  const groups = Array.isArray(input?.groups) ? input.groups : []
  const fileContexts = Array.isArray(input?.fileContexts) ? input.fileContexts : []
  const workspaceContext = input?.workspaceContext
  const memoryContext =
    input?.memoryContext && typeof input.memoryContext === 'object'
      ? input.memoryContext
      : null

  if (!workflow?.label || !workflow?.prompt || !currentPrompt || !previewHtml) {
    throw new Error(
      'Task preview prompt sync requires task, current prompt, and preview HTML.',
    )
  }

  try {
    const { assistantText, response } = await requestLoggedSuggestion({
      scope: 'canvas.preview-prompt-sync',
      system: WORKFLOW_PREVIEW_PROMPT_SYNC_SYSTEM_PROMPT,
      user: buildPromptSyncUserMessage({
        workflow,
        currentPrompt,
        previewHtml,
        editHistory,
        groups,
        fileContexts,
        workspaceContext,
        memoryContext,
      }),
      maxTokens: 1000,
      jsonMode: false,
      metadata: {
        workflow: workflow.label,
        selectedFiles: fileContexts.map((file) => file.relativePath),
        hasWorkspaceTree: Boolean(workspaceContext?.tree),
        hasMarbleMemory: Boolean(buildMemoryContextSection(memoryContext)),
        editHistoryCount: editHistory.length,
        previewHtmlChars: previewHtml.length,
      },
    })

    const prompt = sanitizePromptResult(assistantText, currentPrompt)
    const source = prompt && prompt !== currentPrompt ? 'ai' : 'fallback'

    if (DEBUG) {
      console.log('[app-workflows] preview-prompt-sync ai-response', {
        workflow: workflow.label,
        responseModel: response.model,
        finishReason: response.finishReason,
        assistantChars: assistantText.length,
        acceptedPrompt: source === 'ai',
        currentPromptChars: currentPrompt.length,
        nextPromptChars: prompt.length,
        previewHtmlChars: previewHtml.length,
        editHistoryCount: editHistory.length,
        hasMarbleViewport: previewHtml.includes('marble-preview-viewport'),
        hasMarbleScale: previewHtml.includes('marble-preview-scale'),
        hasMarbleContent: previewHtml.includes('marble-preview-content'),
        hasMarbleBridge: previewHtml.includes('data-marble-preview-bridge'),
        previewStart: assistantText.slice(0, 180),
        previewEnd: assistantText.slice(-180),
      })
      console.log('[app-workflows] preview-prompt-sync raw-response', assistantText)
    }

    return {
      source,
      prompt,
    }
  } catch (error) {
    if (DEBUG) {
      console.log('[app-workflows] preview-prompt-sync ai-error', {
        workflow: workflow.label,
        currentPromptChars: currentPrompt.length,
        previewHtmlChars: previewHtml.length,
        editHistoryCount: editHistory.length,
        hasMarbleViewport: previewHtml.includes('marble-preview-viewport'),
        hasMarbleScale: previewHtml.includes('marble-preview-scale'),
        hasMarbleContent: previewHtml.includes('marble-preview-content'),
        hasMarbleBridge: previewHtml.includes('data-marble-preview-bridge'),
        message: error instanceof Error ? error.message : String(error),
      })
    }
    throw error
  }
}
