import { randomUUID } from 'node:crypto'

import {
  logWorkflowLlmEvent,
  requestLoggedSuggestion,
} from '../workflow-llm-logging.mjs'
import { buildMemoryContextSection } from '../marble-memory-prompt.mjs'
import { extractJsonObject } from '../app-workflow-suggestions.mjs'
import {
  buildTalkModeWorkspaceContextSections,
  formatTalkToolForPrompt,
} from '../prompts/talk-mode-prompts.mjs'
import { buildTaskContextGenerationSection } from '../prompts/task-context-prompts.mjs'
import {
  TALK_CONVERSATION_THINKING_CONFIG,
} from '../talk-conversation-model-config.mjs'
import {
  normalizeTalkAvailableTools,
  normalizeTalkTask,
} from '../talk-mode.mjs'
import { getTalkMcpToolContextCounts } from '../../shared/talk-tool-capabilities.js'
import { normalizeTalkTaskContext } from '../task-context-contract.mjs'
import {
  HALLWAY_ACTION_PANEL_RESPONSE_SCHEMA,
  HALLWAY_ACTION_PANEL_SYSTEM_PROMPT,
} from './action-panel-prompts.mjs'
import { readHallwayText } from './document.mjs'
import { normalizeHallwayReplyAction } from './reply-action.mjs'
import { commitHallwayDiscussionTurn } from './store.mjs'

const HALLWAY_DETAIL_URL_PATTERN = /\bhttps?:\/\/[^\s)]+/g

function normalizeHallwayActionPanelText(value, fieldName) {
  const text = readHallwayText(value)
  if (!text) {
    throw new Error(`Hallway action panel returned no ${fieldName}.`)
  }

  return text
}

function normalizeForDetailComparison(value) {
  return String(value).replace(/\s+/g, ' ').trim().toLowerCase()
}

function extractHallwayDetailUrls(detail) {
  return [...String(detail).matchAll(HALLWAY_DETAIL_URL_PATTERN)].map((match) =>
    match[0].replace(/[.,;:!?]+$/, ''),
  )
}

function isHallwayDetailRepresentedInPrompt(detail, prompt) {
  const normalizedDetail = normalizeForDetailComparison(detail)
  const normalizedPrompt = normalizeForDetailComparison(prompt)
  if (!normalizedDetail) {
    return true
  }

  if (normalizedPrompt.includes(normalizedDetail)) {
    return true
  }

  const urls = extractHallwayDetailUrls(detail)
  return urls.length > 0 && urls.every((url) => prompt.includes(url))
}

function appendMissingIntentionDetailsToTaskPrompt(task, intention) {
  const details = Array.isArray(intention.details)
    ? intention.details
        .map((detail) => readHallwayText(detail))
        .filter(Boolean)
    : []
  if (details.length === 0) {
    return task
  }

  const missingDetails = details.filter(
    (detail) => !isHallwayDetailRepresentedInPrompt(detail, task.prompt),
  )
  if (missingDetails.length === 0) {
    return task
  }

  return {
    ...task,
    prompt: [
      task.prompt,
      'Held context:',
      ...missingDetails.map((detail) => `- ${detail}`),
    ].join('\n\n'),
  }
}

function formatSelectedIntentionForPrompt(intention) {
  return [
    'SELECTED INTENTION JSON:',
    JSON.stringify(
      {
        id: intention.id,
        title: intention.title,
        dueText: intention.dueText,
        holdingNote: intention.holdingNote,
        details: intention.details,
        status: intention.status,
        ...(intention.taskDraft ? { taskDraft: intention.taskDraft } : {}),
      },
      null,
      2,
    ),
  ].join('\n')
}

export async function generateHallwayActionPanel(input) {
  input?.signal?.throwIfAborted()
  const intention = input?.intention
  if (!intention || typeof intention !== 'object') {
    throw new Error('Hallway action panel needs an intention.')
  }

  const availableTools = normalizeTalkAvailableTools(input?.availableTools)
  const mcpToolContextCounts = getTalkMcpToolContextCounts(availableTools)
  const memorySection = buildMemoryContextSection(input?.memoryContext)
  const userSections = [
    [
      'CURRENT DATE:',
      new Date().toLocaleString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZoneName: 'short',
      }),
    ].join('\n'),
    formatSelectedIntentionForPrompt(intention),
  ]

  const taskContextSection = buildTaskContextGenerationSection(
    input?.taskContext,
  )
  if (taskContextSection) {
    userSections.push(taskContextSection)
  }

  userSections.push(
    ...buildTalkModeWorkspaceContextSections({
      workspaceContext: input?.workspaceContext,
      attachedWorkspaceContext: input?.attachedWorkspaceContext,
    }),
  )

  if (memorySection) {
    userSections.push(memorySection)
  }

  if (availableTools.length > 0) {
    userSections.push(
      [
        'AVAILABLE TALK TOOLS:',
        ...availableTools.map((tool) => formatTalkToolForPrompt(tool)),
      ].join('\n'),
    )
  }

  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'hallway.action-panel',
    system: HALLWAY_ACTION_PANEL_SYSTEM_PROMPT,
    user: userSections.join('\n\n'),
    responseSchema: HALLWAY_ACTION_PANEL_RESPONSE_SCHEMA,
    thinkingConfig: TALK_CONVERSATION_THINKING_CONFIG,
    contextFiles: Array.isArray(input?.attachmentContextFiles)
      ? input.attachmentContextFiles
      : [],
    signal: input?.signal,
    metadata: {
      intentionId:
        typeof intention.id === 'string' ? intention.id : '',
      intentionTitleLength:
        typeof intention.title === 'string' ? intention.title.length : 0,
      availableToolCount: availableTools.length,
      availableMcpServerCount: mcpToolContextCounts.serverCount,
      availableMcpToolCount: mcpToolContextCounts.toolCount,
      availableMcpToolSchemaCount: mcpToolContextCounts.schemaCount,
      hasMemory: Boolean(memorySection),
      hasTaskContext: Boolean(taskContextSection),
      hasWorkspaceTree: Boolean(input?.workspaceContext),
      workspaceContextFileCount: input?.workspaceContextFileCount ?? 0,
      workspaceContextSummary: input?.workspaceContextSummary ?? null,
      workspaceContextTiming: input?.workspaceContextTiming ?? null,
      imageAttachmentCount: input?.imageAttachmentCount ?? 0,
    },
  })

  const parsedJson = extractJsonObject(assistantText)
  const reply = readHallwayText(parsedJson?.reply)
  if (!reply) {
    throw new Error('Hallway action panel returned no reply.')
  }
  const action = normalizeHallwayReplyAction(parsedJson?.action)
  const generatedTask = normalizeTalkTask(
    {
      ...parsedJson?.task,
      attachments: input?.taskContext?.images,
    },
    availableTools,
    input?.taskContext?.files ?? [],
  )
  const restoredTask = intention.taskDraft
    ? normalizeTalkTask(
        intention.taskDraft,
        availableTools,
        input?.taskContext?.files ?? [],
      )
    : generatedTask
  const task = restoredTask
    ? appendMissingIntentionDetailsToTaskPrompt(restoredTask, intention)
    : null
  if (!task) {
    throw new Error('Hallway action panel returned no task.')
  }

  const panelText = {
    panelTitle: normalizeHallwayActionPanelText(
      parsedJson?.panelTitle,
      'panel title',
    ),
    timingLine: readHallwayText(parsedJson?.timingLine) || null,
    holdingLine: normalizeHallwayActionPanelText(
      parsedJson?.holdingLine,
      'holding line',
    ),
    firstStep: normalizeHallwayActionPanelText(
      parsedJson?.firstStep,
      'first step',
    ),
    doingSummary: normalizeHallwayActionPanelText(
      parsedJson?.doingSummary,
      'doing summary',
    ),
  }

  const discussionId =
    readHallwayText(input?.taskContext?.holdingDiscussionId) || randomUUID()
  const taskContext = normalizeTalkTaskContext({
    ...input.taskContext,
    holdingDiscussionId: discussionId,
  })
  input?.signal?.throwIfAborted()
  const committed = await commitHallwayDiscussionTurn({
    userDataPath: input.userDataPath,
    workspaceRoot: input.workspaceRoot,
    discussionId,
    intentionId: intention.id,
    userMessage: '',
    assistantReply: reply,
    action,
    taskDraft: task,
    taskContext,
  })
  const discussion = committed.discussion
  const savedTask = committed.taskDraft
  const savedTaskContext = committed.taskContext
  const panel = {
    ...panelText,
    task: savedTask,
    taskContext: savedTaskContext,
  }

  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'hallway.action-panel',
    output: {
      decision: 'draft',
      panel,
      reply,
      action,
      discussionId: discussion.id,
      turnCount: discussion.turns.length,
      parsedJson,
    },
  })

  return {
    source: 'ai',
    panel,
    reply,
    action,
    discussion,
    task: savedTask,
    taskContext: savedTaskContext,
  }
}
