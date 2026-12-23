import { randomUUID } from 'node:crypto'

import {
  logWorkflowLlmEvent,
  requestLoggedSuggestion,
} from '../workflow-llm-logging.mjs'
import { buildMemoryContextSection } from '../marble-memory-prompt.mjs'
import { extractJsonObject } from '../app-workflow-suggestions.mjs'
import {
  TALK_CONVERSATION_THINKING_CONFIG,
} from '../talk-conversation-model-config.mjs'
import { normalizeTalkTaskContext } from '../task-context-contract.mjs'
import { normalizeTalkTask } from '../talk-mode.mjs'
import { normalizeHallwayDocument, readHallwayText } from './document.mjs'
import { normalizeHallwayReplyAction } from './reply-action.mjs'
import {
  buildHallwayDiscussionUserPrompt,
  HALLWAY_DISCUSSION_RESPONSE_SCHEMA,
  HALLWAY_DISCUSSION_SYSTEM_PROMPT,
} from './discussion-prompts.mjs'
import {
  commitHallwayDiscussionTurn,
  loadHallwayDiscussion,
} from './store.mjs'

function normalizeDiscussionTask(value, taskContext, fieldName = 'current task') {
  const task = normalizeTalkTask(
    {
      ...value,
      attachments:
        taskContext.images.length > 0 ? taskContext.images : value?.attachments,
    },
    [...(Array.isArray(value?.tools) ? value.tools : []), ...taskContext.tools],
    taskContext.files,
  )
  if (!task) {
    throw new Error(`Hallway discussion needs a ${fieldName}.`)
  }
  return task
}

function tasksMatch(left, right) {
  return (
    left.label === right.label &&
    left.summary === right.summary &&
    left.prompt === right.prompt &&
    JSON.stringify(left.tools) === JSON.stringify(right.tools) &&
    JSON.stringify(left.attachedFiles) === JSON.stringify(right.attachedFiles) &&
    JSON.stringify(left.attachments ?? []) === JSON.stringify(right.attachments ?? [])
  )
}

export async function generateHallwayDiscussionTurn(input) {
  input?.signal?.throwIfAborted()
  const intention = input?.intention
  if (!intention || typeof intention !== 'object') {
    throw new Error('Hallway discussion needs an intention.')
  }
  const document = normalizeHallwayDocument({
    intentionsById: { [intention.id]: intention },
    intentionOrder: [intention.id],
  })
  const normalizedIntention = document.intentionsById[intention.id]
  const taskContext = normalizeTalkTaskContext(normalizedIntention.taskContext)
  const task = normalizeDiscussionTask(input?.task, taskContext)
  const message = readHallwayText(input?.message)
  if (!message) {
    throw new Error('Hallway discussion needs a message.')
  }
  const requestedDiscussionId = readHallwayText(input?.discussionId)
  const { discussion: existingDiscussion } = await loadHallwayDiscussion({
    userDataPath: input.userDataPath,
    workspaceRoot: input.workspaceRoot,
    intentionId: normalizedIntention.id,
    discussionId: requestedDiscussionId || undefined,
  })
  if (requestedDiscussionId && !existingDiscussion) {
    throw new Error('Hallway discussion was not found.')
  }
  if (existingDiscussion?.status === 'completed') {
    throw new Error('This Hallway discussion already belongs to a task run.')
  }

  const discussionId = existingDiscussion?.id ?? randomUUID()
  const turns = existingDiscussion?.turns ?? []
  const memorySection = buildMemoryContextSection(input?.memoryContext)
  const user = buildHallwayDiscussionUserPrompt({
    currentDate: new Date().toLocaleString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }),
    intention: normalizedIntention,
    task,
    turns,
    message,
    memorySection,
    workspaceContext: input?.workspaceContext,
    attachedWorkspaceContext: input?.attachedWorkspaceContext,
  })

  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'hallway.discussion',
    system: HALLWAY_DISCUSSION_SYSTEM_PROMPT,
    user,
    responseSchema: HALLWAY_DISCUSSION_RESPONSE_SCHEMA,
    thinkingConfig: TALK_CONVERSATION_THINKING_CONFIG,
    contextFiles: Array.isArray(input?.attachmentContextFiles)
      ? input.attachmentContextFiles
      : [],
    signal: input?.signal,
    metadata: {
      discussionId,
      intentionId: normalizedIntention.id,
      priorTurnCount: turns.length,
      hasUserMessage: Boolean(message),
      hasMemory: Boolean(memorySection),
      attachmentCount: Array.isArray(input?.attachmentContextFiles)
        ? input.attachmentContextFiles.length
        : 0,
      hasWorkspaceTree: Boolean(input?.workspaceContext),
      workspaceContextFileCount: input?.workspaceContextFileCount ?? 0,
      workspaceContextSummary: input?.workspaceContextSummary ?? null,
      workspaceContextTiming: input?.workspaceContextTiming ?? null,
      imageAttachmentCount: input?.imageAttachmentCount ?? 0,
    },
  })

  const parsedJson = extractJsonObject(assistantText)
  const reply = readHallwayText(parsedJson?.reply)
  const action = normalizeHallwayReplyAction(parsedJson?.action)
  const returnedTask = normalizeDiscussionTask(
    parsedJson?.task,
    taskContext,
    'task update',
  )
  if (!reply) {
    throw new Error('Hallway discussion returned no reply.')
  }
  const taskChanged = !tasksMatch(returnedTask, task)
  input?.signal?.throwIfAborted()
  const committed = await commitHallwayDiscussionTurn({
    userDataPath: input.userDataPath,
    workspaceRoot: input.workspaceRoot,
    discussionId,
    intentionId: normalizedIntention.id,
    userMessage: message,
    assistantReply: reply,
    action,
    taskDraft: returnedTask,
    taskContext: {
      ...taskContext,
      holdingDiscussionId: discussionId,
    },
  })
  const discussion = committed.discussion
  const savedTask = committed.taskDraft
  const savedTaskContext = committed.taskContext

  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'hallway.discussion',
    output: {
      discussionId,
      reply,
      action,
      task: savedTask,
      taskChanged,
      parsedJson,
      turnCount: discussion.turns.length,
    },
  })

  return {
    source: 'ai',
    requestId,
    discussion,
    reply,
    action,
    task: savedTask,
    taskContext: savedTaskContext,
  }
}

export async function getHallwayDiscussionRunContext(input) {
  const { discussion } = await loadHallwayDiscussion({
    userDataPath: input.userDataPath,
    workspaceRoot: input.workspaceRoot,
    intentionId: input.intentionId,
    discussionId: input.discussionId,
  })
  if (!discussion) {
    return null
  }
  return {
    discussionId: discussion.id,
    action: discussion.action ?? null,
    turnCount: discussion.turns.length,
    turns: discussion.turns.map((turn) => ({
      role: turn.role,
      text: turn.text,
    })),
  }
}
