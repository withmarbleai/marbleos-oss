import {
  logWorkflowLlmEvent,
  requestLoggedSuggestion,
} from '../workflow-llm-logging.mjs'
import { buildMemoryContextSection } from '../marble-memory-prompt.mjs'
import { extractJsonObject } from '../app-workflow-suggestions.mjs'
import {
  HALLWAY_NEXT_MOVE_RESPONSE_SCHEMA,
  HALLWAY_NEXT_MOVE_SYSTEM_PROMPT,
} from './next-move-prompts.mjs'
import {
  normalizeHallwayDocument,
  readHallwayText,
} from './document.mjs'


function normalizeCompletedMove(value) {
  if (!value || typeof value !== 'object') {
    throw new Error('Hallway next move needs a completed move.')
  }

  return {
    id: readHallwayText(value.id),
    label: readHallwayText(value.label),
    status: readHallwayText(value.status),
    resultSummary: readHallwayText(value.resultSummary),
  }
}

function formatIntentionForPrompt(intention) {
  return [
    'INTENTION JSON:',
    JSON.stringify(
      {
        id: intention.id,
        title: intention.title,
        dueText: intention.dueText,
        firstMove: intention.firstMove,
        holdingNote: intention.holdingNote,
        details: intention.details,
        status: intention.status,
        moves: intention.moves,
      },
      null,
      2,
    ),
  ].join('\n')
}

function formatCompletedMoveForPrompt(completedMove) {
  return [
    'COMPLETED MOVE JSON:',
    JSON.stringify(completedMove, null, 2),
  ].join('\n')
}

export async function generateHallwayNextMove(input) {
  const intention = input?.intention
  if (!intention || typeof intention !== 'object') {
    throw new Error('Hallway next move needs an intention.')
  }

  const document = normalizeHallwayDocument({
    intentionsById: {
      [intention.id]: intention,
    },
    intentionOrder: [intention.id],
  })
  const normalizedIntention = document.intentionsById[intention.id]
  const completedMove = normalizeCompletedMove(input?.completedMove)
  const resultSummary = readHallwayText(input?.resultSummary)
  const resultText = readHallwayText(input?.resultText)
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
    formatIntentionForPrompt(normalizedIntention),
    formatCompletedMoveForPrompt(completedMove),
    ['RESULT SUMMARY:', resultSummary || completedMove.resultSummary].join('\n'),
  ]

  if (resultText) {
    userSections.push(['RESULT TEXT:', resultText].join('\n'))
  }

  if (memorySection) {
    userSections.push(memorySection)
  }

  const { requestId, assistantText } = await requestLoggedSuggestion({
    scope: 'hallway.next-move',
    system: HALLWAY_NEXT_MOVE_SYSTEM_PROMPT,
    user: userSections.join('\n\n'),
    responseSchema: HALLWAY_NEXT_MOVE_RESPONSE_SCHEMA,
    metadata: {
      intentionId: normalizedIntention.id,
      completedMoveId: completedMove.id,
      hasMemory: Boolean(memorySection),
      hasResultText: Boolean(resultText),
    },
  })

  const parsedJson = extractJsonObject(assistantText)
  const label = readHallwayText(parsedJson?.label)
  if (!label) {
    throw new Error('Hallway next move returned no label.')
  }

  logWorkflowLlmEvent('llm.parsed', {
    requestId,
    scope: 'hallway.next-move',
    output: {
      move: { label },
      parsedJson,
    },
  })

  return {
    source: 'ai',
    move: {
      label,
    },
  }
}
