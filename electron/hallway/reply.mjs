import {
  logWorkflowLlmEvent,
  requestLoggedSuggestion,
} from '../workflow-llm-logging.mjs'
import {
  normalizeHallwayDocument,
  readHallwayText,
} from './document.mjs'
import { buildMemoryContextSection } from '../marble-memory-prompt.mjs'
import { extractJsonObject } from '../app-workflow-suggestions.mjs'
import {
  TALK_CONVERSATION_THINKING_CONFIG,
} from '../talk-conversation-model-config.mjs'
import {
  HALLWAY_REPLY_RESPONSE_SCHEMA,
  HALLWAY_REPLY_SYSTEM_PROMPT,
  formatHallwayCurrentDateForPrompt,
  formatHallwayDocumentForPrompt,
} from './prompts.mjs'
import { normalizeHallwayPatchResult } from './reply-result.mjs'
import { buildTalkModeWorkspaceContextSections } from '../prompts/talk-mode-prompts.mjs'

function normalizeHallwayHistory(value) {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .filter((turn) => turn && typeof turn === 'object')
    .map((turn) => ({
      role: turn.role === 'marble' ? 'marble' : 'user',
      text: readHallwayText(turn.text),
    }))
    .filter((turn) => turn.text)
}

function formatHallwayHistoryForPrompt(history) {
  if (history.length === 0) {
    return ''
  }

  return [
    'HALLWAY CONVERSATION SO FAR:',
    ...history.map((turn) => `${turn.role === 'marble' ? 'Marble' : 'User'}: ${turn.text}`),
  ].join('\n')
}

function formatFocusedPanelContextForPrompt(value) {
  if (!value || typeof value !== 'object') {
    return ''
  }

  const focusedIntentionId = readHallwayText(value.focusedIntentionId)
  const panelTitle = readHallwayText(value.panelTitle)
  const timingLine = readHallwayText(value.timingLine)
  const holdingLine = readHallwayText(value.holdingLine)
  const firstStep = readHallwayText(value.firstStep)
  const doingSummary = readHallwayText(value.doingSummary)

  if (
    !focusedIntentionId &&
    !panelTitle &&
    !timingLine &&
    !holdingLine &&
    !firstStep &&
    !doingSummary
  ) {
    return ''
  }

  return [
    'FOCUSED ACTION PANEL CONTEXT:',
    JSON.stringify(
      {
        focusedIntentionId,
        panelTitle,
        timingLine,
        holdingLine,
        firstStep,
        doingSummary,
      },
      null,
      2,
    ),
  ].join('\n')
}

function patchUpdatesHeldIntention(patch) {
  return patch.some(
    (operation) =>
      (operation.op === 'add' || operation.op === 'replace') &&
      operation.path.startsWith('/intentionsById/'),
  )
}

function removeHeldIntentionFollowUpQuestions(reply) {
  const acknowledgement = reply
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !sentence.includes('?'))
    .join(' ')
    .trim()

  if (!acknowledgement) {
    throw new Error('Hallway returned no acknowledgement for the held intention.')
  }

  return acknowledgement
}

export async function generateHallwayReply(input) {
  const message = readHallwayText(input?.message)
  if (!message) {
    throw new Error('Hallway needs a message.')
  }

  const history = normalizeHallwayHistory(input?.history)
  const document = normalizeHallwayDocument(input?.document)
  const memorySection = buildMemoryContextSection(input?.memoryContext)
  const attachmentContextFiles = Array.isArray(input?.attachmentContextFiles)
    ? input.attachmentContextFiles
    : []
  const userSections = [
    formatHallwayCurrentDateForPrompt(),
    formatHallwayDocumentForPrompt(document),
  ]

  const historySection = formatHallwayHistoryForPrompt(history)
  if (historySection) {
    userSections.push(historySection)
  }

  if (memorySection) {
    userSections.push(memorySection)
  }

  userSections.push(
    ...buildTalkModeWorkspaceContextSections({
      workspaceContext: input?.workspaceContext,
      attachedWorkspaceContext: input?.attachedWorkspaceContext,
    }),
  )

  const focusedPanelContext = formatFocusedPanelContextForPrompt(
    input?.focusedPanel,
  )
  if (focusedPanelContext) {
    userSections.push(focusedPanelContext)
  }

  userSections.push(['LATEST USER MESSAGE:', message].join('\n'))

  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'hallway.reply',
    system: HALLWAY_REPLY_SYSTEM_PROMPT,
    user: userSections.join('\n\n'),
    responseSchema: HALLWAY_REPLY_RESPONSE_SCHEMA,
    thinkingConfig: TALK_CONVERSATION_THINKING_CONFIG,
    contextFiles: attachmentContextFiles,
    metadata: {
      messageLength: message.length,
      historyTurnCount: history.length,
      intentionCount: document.intentionOrder.length,
      hasMemory: Boolean(memorySection),
      hasFocusedPanelContext: Boolean(focusedPanelContext),
      attachmentCount: attachmentContextFiles.length,
      hasWorkspaceTree: Boolean(input?.workspaceContext),
      workspaceContextFileCount: input?.workspaceContextFileCount ?? 0,
      workspaceContextSummary: input?.workspaceContextSummary ?? null,
      workspaceContextTiming: input?.workspaceContextTiming ?? null,
      imageAttachmentCount: input?.imageAttachmentCount ?? 0,
    },
  })

  const parsedJson = extractJsonObject(assistantText)
  const rawReply = typeof parsedJson?.reply === 'string' ? parsedJson.reply.trim() : ''
  if (!rawReply) {
    throw new Error('Hallway returned no reply.')
  }

  const {
    patch,
    focusIntentionId,
    currentIntentionId,
    document: nextDocument,
  } = normalizeHallwayPatchResult(parsedJson, document)
  const reply = patchUpdatesHeldIntention(patch)
    ? removeHeldIntentionFollowUpQuestions(rawReply)
    : rawReply

  console.info('[hallway-mode] AI output', {
    requestId,
    rawAssistantText: assistantText,
    parsedJson,
    normalizedPatch: patch,
    focusIntentionId,
    currentIntentionId,
    nextDocument,
  })

  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'hallway.reply',
    output: {
      reply,
      patch,
      focusIntentionId,
      currentIntentionId,
      document: nextDocument,
      parsedJson,
    },
  })

  return {
    source: 'ai',
    requestId,
    reply,
    patch,
    focusIntentionId,
    currentIntentionId,
    document: nextDocument,
  }
}
