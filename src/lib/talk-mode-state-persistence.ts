import { DEFAULT_TALK_MODE_BOARD_ID } from '../../shared/talk-mode-boards.js'

const TALK_IMAGE_DATA_URL_PATTERN =
  /data:image\/[a-zA-Z0-9.+-]+;base64,[a-zA-Z0-9+/=]+/g
const TALK_APP_SERVER_DELTA_METHODS_TO_SKIP = new Set([
  'item/agentMessage/delta',
  'item/reasoning/summaryTextDelta',
  'item/commandExecution/outputDelta',
  'item/fileChange/outputDelta',
  'item/fileChange/patchUpdated',
])

export function getTalkTaskCardActivitySignature(
  status: 'running' | 'completed' | 'failed',
  artifactPaths: string[],
) {
  return [status, artifactPaths.join('|')].join('\n')
}

type TalkModeTaskCardPersistenceInput = Omit<
  TalkModeTaskCardState,
  'displayAttachments'
> & {
  displayAttachments?: TalkModeAttachment[]
  attachments?: TalkModeAttachment[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function compactTalkImageDataUrlString(value: string) {
  return value.includes('data:image/')
    ? value.replace(
        TALK_IMAGE_DATA_URL_PATTERN,
        '[Talk image data URL omitted from persisted state]',
      )
    : value
}

function compactTalkImageDataUrlsForPersistence(value: unknown): unknown {
  if (typeof value === 'string') {
    return compactTalkImageDataUrlString(value)
  }

  if (Array.isArray(value)) {
    return value.map((item) => compactTalkImageDataUrlsForPersistence(item))
  }

  if (!isRecord(value)) {
    return value
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      compactTalkImageDataUrlsForPersistence(item),
    ]),
  )
}

function readAppServerItem(parsed: Record<string, unknown>) {
  if (isRecord(parsed.item)) {
    return parsed.item
  }

  const params = isRecord(parsed.params) ? parsed.params : null
  return params && isRecord(params.item) ? params.item : null
}

function isAppServerUserMessageOutput(parsed: unknown) {
  if (!isRecord(parsed)) {
    return false
  }

  const item = readAppServerItem(parsed)
  const itemType = typeof item?.type === 'string' ? item.type : ''

  return itemType === 'userMessage' || itemType === 'user_message'
}

function isSkippedAppServerDeltaOutput(parsed: unknown) {
  if (!isRecord(parsed)) {
    return false
  }

  const method = typeof parsed.method === 'string' ? parsed.method : ''
  return TALK_APP_SERVER_DELTA_METHODS_TO_SKIP.has(method)
}

export function compactTalkModeStateEventForPersistence(
  event: AgentStreamEvent,
): AgentStreamEvent | null {
  if (event.type !== 'agent.output') {
    return event
  }

  if (
    isAppServerUserMessageOutput(event.parsed) ||
    isSkippedAppServerDeltaOutput(event.parsed)
  ) {
    return null
  }

  if (event.parsed === undefined) {
    return {
      ...event,
      raw: compactTalkImageDataUrlString(event.raw ?? ''),
    }
  }

  return {
    type: event.type,
    stream: event.stream,
    parsed: compactTalkImageDataUrlsForPersistence(event.parsed),
    timestamp: event.timestamp,
  }
}

export function compactTalkModeRunForPersistence(
  run: TalkModeRunState,
): TalkModeRunState {
  const displayAttachments = cloneTalkModeAttachments(run.displayAttachments)
  const compactedRun: TalkModeRunState = {
    ...run,
    workflowLabel:
      typeof run.workflowLabel === 'string'
        ? compactTalkImageDataUrlString(run.workflowLabel)
        : run.workflowLabel,
    prompt: compactTalkImageDataUrlString(run.prompt),
    promptEdits: run.promptEdits?.map((edit) => ({
      ...edit,
      label: compactTalkImageDataUrlString(edit.label),
      originalText: compactTalkImageDataUrlString(edit.originalText),
      value: compactTalkImageDataUrlString(edit.value),
    })),
    instructionSkills: run.instructionSkills?.map((skill) => ({
      name: skill.name,
      displayName: skill.displayName,
    })),
    ...(run.selectedToolIds
      ? { selectedToolIds: [...run.selectedToolIds] }
      : {}),
    events: run.events.flatMap((event) => {
      const compactedEvent = compactTalkModeStateEventForPersistence(event)
      return compactedEvent ? [compactedEvent] : []
    }),
  }

  if (displayAttachments.length > 0) {
    compactedRun.displayAttachments = displayAttachments
  } else {
    delete compactedRun.displayAttachments
  }

  return compactedRun
}

function cloneTalkModeAttachments(attachments: TalkModeAttachment[] | undefined) {
  return Array.isArray(attachments)
    ? attachments.map((attachment) => ({ ...attachment }))
    : []
}

export function normalizeTalkModeTaskCardDisplayState(
  card: TalkModeTaskCardPersistenceInput,
): TalkModeTaskCardState & { boardId: string } {
  const displayAttachments = cloneTalkModeAttachments(
    card.displayAttachments ?? card.attachments,
  )

  const normalizedCard: TalkModeTaskCardState & { boardId: string } = {
    cardId: card.cardId,
    threadRootId: card.threadRootId,
    boardId: card.boardId ?? DEFAULT_TALK_MODE_BOARD_ID,
    label: compactTalkImageDataUrlString(card.label),
    summary: compactTalkImageDataUrlString(card.summary),
    prompt: compactTalkImageDataUrlString(card.prompt),
    ...(card.toolIds && card.toolIds.length > 0
      ? { toolIds: [...card.toolIds] }
      : {}),
    ...(card.instructionSkills && card.instructionSkills.length > 0
      ? {
          instructionSkills: card.instructionSkills.map((skill) => ({
            ...skill,
          })),
        }
      : {}),
    x: card.x,
    y: card.y,
    createdAtMs: card.createdAtMs,
    updatedAtMs: card.updatedAtMs,
    ...(card.minimized === undefined ? {} : { minimized: card.minimized }),
    ...(displayAttachments.length > 0 ? { displayAttachments } : {}),
  }

  return normalizedCard
}

export function normalizeStoredTalkModeTaskCard(
  card: TalkModeTaskCardPersistenceInput,
): TalkModeTaskCardState & { boardId: string } {
  return normalizeTalkModeTaskCardDisplayState(card)
}
