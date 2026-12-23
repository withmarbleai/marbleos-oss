export type HallwayMove = {
  id: string
  label: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  taskCardId?: string
  threadRootId?: string
  doingSummary?: string
  resultSummary?: string
  resultText?: string
  completedAt?: string
  resultViewedAt?: string
}

export type HallwayIntentionItem = {
  id: string
  title: string
  dueText: string
  firstMove: string
  holdingNote: string
  details: string[]
  status: HallwayIntentionStatus
  moves: HallwayMove[]
  taskDraft?: HallwayTaskDraft
  taskContext?: TalkTaskContext
}

export type HallwayTaskDraft = TalkModeTask

export type HallwayIntentionsDocument = {
  intentionsById: Record<string, HallwayIntentionItem>
  intentionOrder: string[]
}

export type HallwayActionPanelContent = {
  panelTitle: string
  timingLine: string | null
  holdingLine: string
  firstStep: string
  doingSummary: string
  task: TalkModeTask
  taskContext: TalkTaskContext
}

export type HallwayActionPanelState =
  | {
      status: 'loading'
      intention: HallwayIntentionItem
    }
  | {
      status: 'ready'
      intention: HallwayIntentionItem
      panel: HallwayActionPanelContent
    }
  | {
      status: 'running'
      intention: HallwayIntentionItem
      panel: HallwayActionPanelContent
    }
  | {
      status: 'error'
      intention: HallwayIntentionItem
      message: string
    }

export const INITIAL_HALLWAY_INTENTIONS_DOCUMENT: HallwayIntentionsDocument = {
  intentionsById: {},
  intentionOrder: [],
}

export const INITIAL_HALLWAY_INTENTIONS: HallwayIntentionItem[] =
  hallwayDocumentToIntentions(INITIAL_HALLWAY_INTENTIONS_DOCUMENT)

export function hallwayIntentionsToDocument(
  intentions: HallwayIntentionItem[],
): HallwayIntentionsDocument {
  return {
    intentionsById: Object.fromEntries(
      intentions.map((intention) => [
        intention.id,
        {
          id: intention.id,
          title: intention.title,
          dueText: intention.dueText,
          firstMove: intention.firstMove,
          holdingNote: intention.holdingNote,
          details: intention.details,
          status: intention.status,
          moves: intention.moves,
          ...(intention.taskDraft ? { taskDraft: intention.taskDraft } : {}),
          ...(intention.taskContext ? { taskContext: intention.taskContext } : {}),
        },
      ]),
    ),
    intentionOrder: intentions.map((intention) => intention.id),
  }
}

export function hallwayDocumentToIntentions(
  document: HallwayIntentionsDocument,
): HallwayIntentionItem[] {
  return document.intentionOrder
    .map((id) => document.intentionsById[id])
    .filter((intention): intention is HallwayIntentionItem => Boolean(intention))
}
