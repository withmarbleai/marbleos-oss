import { createCustomWidgetTaskContext } from '../../../prompts/talk-task-context.ts'

const CUSTOM_WIDGET_TASK_LABEL_MAX_LENGTH = 80

export type CustomWidgetTaskPromotionInput = {
  widgetId: string
  widgetName: string
  instructions: string
  connections: CustomFeedWidgetConnection[]
  result: CustomWidgetResult
  selections: CustomWidgetSelection[]
  history: CustomWidgetQuestionHistoryTurn[]
}

export function getCustomWidgetTaskContextForFirstFollowUp(
  turns: Array<{
    taskContext?: TalkTaskContext
    events: Array<{ kind: string }>
  }>,
) {
  if (
    turns.some((turn) =>
      turn.events.some((event) => event.kind === 'session-started'),
    )
  ) {
    return null
  }

  return (
    turns.find((turn) => turn.taskContext?.source === 'custom_widget')
      ?.taskContext ?? null
  )
}

function truncateCustomWidgetTaskLabel(question: string) {
  const trimmedQuestion = question.trim()
  if (trimmedQuestion.length <= CUSTOM_WIDGET_TASK_LABEL_MAX_LENGTH) {
    return trimmedQuestion
  }

  return `${trimmedQuestion
    .slice(0, CUSTOM_WIDGET_TASK_LABEL_MAX_LENGTH - 3)
    .trimEnd()}...`
}

export function buildCustomWidgetTaskPromotion(input: {
  promotion: CustomWidgetTaskPromotionInput
  appId: string | null
  x: number
  y: number
  createdAtMs: number
  createId: () => string
}) {
  const { promotion } = input
  const latestTurn = promotion.history.at(-1)
  if (!latestTurn) {
    throw new Error('A completed widget answer is required to continue as a task.')
  }

  const threadRootId = input.createId()
  const firstTurnCreatedAtMs =
    input.createdAtMs - Math.max(0, promotion.history.length * 2)
  const taskContext = createCustomWidgetTaskContext({
    capturedAt: new Date(input.createdAtMs).toISOString(),
    turns: promotion.history.flatMap((turn) => [
      { role: 'user' as const, text: turn.question },
      { role: 'marble' as const, text: turn.answer },
    ]),
    widgetId: promotion.widgetId,
    widgetName: promotion.widgetName,
    instructions: promotion.instructions,
    connections: promotion.connections,
    result: promotion.result,
    selections: promotion.selections,
  })
  const label = truncateCustomWidgetTaskLabel(latestTurn.question)
  const runs: TalkModeRunState[] = promotion.history.map((turn, index) => {
    const createdAtMs = firstTurnCreatedAtMs + index * 2
    const assistantMessageId = input.createId()
    return {
      id: input.createId(),
      threadRootId,
      workflowLabel: label,
      appId: input.appId,
      filePath: null,
      secondaryFilePath: null,
      fileContextKey: null,
      outputDirectoryRelativePath: null,
      prompt: turn.question,
      ...(index === 0 ? { taskContext } : {}),
      createdAt: new Date(createdAtMs).toISOString(),
      status: 'completed',
      exitCode: 0,
      events: [
        {
          type: 'agent.output',
          stream: 'stdout',
          parsed: {
            method: 'item/completed',
            params: {
              item: {
                id: assistantMessageId,
                type: 'agentMessage',
                text: turn.answer,
              },
            },
          },
          timestamp: new Date(createdAtMs).toISOString(),
        },
        {
          type: 'session.complete',
          exitCode: 0,
          success: true,
          timestamp: new Date(createdAtMs + 1).toISOString(),
        },
      ],
    }
  })

  return {
    runs,
    card: {
      threadRootId,
      label,
      summary: `Continued from ${promotion.widgetName}.`,
      prompt: latestTurn.question,
      toolIds: promotion.connections.map((connection) => connection.id),
      x: input.x,
      y: input.y,
      createdAtMs: input.createdAtMs,
      updatedAtMs: input.createdAtMs,
    } satisfies Omit<TalkModeTaskCardState, 'cardId' | 'attachments'>,
  }
}
