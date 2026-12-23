import jsonpatch from 'fast-json-patch'

import {
  HALLWAY_INTENTION_EXECUTION_STATUSES,
  HALLWAY_INTENTION_STATUSES,
  HALLWAY_JSON_PATCH_OPS,
  HALLWAY_MOVE_STATUSES,
  HALLWAY_PATCH_REPLACE_FIELDS,
  HallwayTaskDraftSchema,
} from './contract.mjs'
import { normalizeTalkTaskContext } from '../task-context-contract.mjs'

const HALLWAY_INTENTION_ID_PATTERN = /^[A-Za-z0-9_-]+$/

export function readHallwayText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function readHallwayString(value, fieldName, { required = false } = {}) {
  if (typeof value !== 'string') {
    if (required) {
      throw new Error(`Hallway ${fieldName} must be a string.`)
    }
    return ''
  }

  const text = value.trim()
  if (required && !text) {
    throw new Error(`Hallway ${fieldName} is required.`)
  }
  return text
}

function readOptionalHallwayStringProperty(value, fieldName) {
  const text = readHallwayString(value, fieldName)
  return text ? { [fieldName]: text } : {}
}

function normalizeHallwayTaskDraft(value) {
  if (value === undefined || value === null) {
    return {}
  }

  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Hallway task draft must be an object.')
  }

  return {
    taskDraft: HallwayTaskDraftSchema.parse(value),
  }
}

function normalizeHallwayTaskContext(value) {
  return value === undefined || value === null
    ? {}
    : { taskContext: normalizeTalkTaskContext(value) }
}

function assertHallwayIntentionId(id) {
  if (!id || !HALLWAY_INTENTION_ID_PATTERN.test(id)) {
    throw new Error('Hallway intention ids must use letters, numbers, underscores, or hyphens.')
  }
}

function normalizeHallwayIntention(value, expectedId) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Hallway document contains an invalid intention.')
  }

  const id = readHallwayString(value.id, 'intention id', { required: true })
  assertHallwayIntentionId(id)
  if (expectedId && id !== expectedId) {
    throw new Error('Hallway intention id does not match its document key.')
  }

  const title = readHallwayString(value.title ?? value.text, 'intention title', {
    required: true,
  })
  const details = normalizeHallwayDetails(value.details)
  if (value.text && !value.title) {
    details.unshift(readHallwayString(`Original capture: ${value.text}`, 'intention detail'))
  }

  const firstMove = readHallwayString(value.firstMove, 'intention firstMove')

  return {
    id,
    title,
    dueText: readHallwayString(value.dueText, 'intention dueText'),
    firstMove,
    holdingNote: readHallwayString(value.holdingNote, 'intention holdingNote'),
    details,
    status: normalizeHallwayIntentionStatus(value.status),
    moves: normalizeHallwayMoves({
      moves: value.moves,
      firstMove,
      execution: value.execution,
    }),
    ...normalizeHallwayTaskDraft(value.taskDraft),
    ...normalizeHallwayTaskContext(value.taskContext),
  }
}

function normalizeHallwayMoveStatus(status) {
  const normalizedStatus = readHallwayString(status, 'move status', {
    required: true,
  })
  if (!HALLWAY_MOVE_STATUSES.includes(normalizedStatus)) {
    throw new Error('Hallway move status is invalid.')
  }

  return normalizedStatus
}

function normalizeHallwayMove(value, index) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Hallway move must be an object.')
  }

  const id = readHallwayText(value.id) || `move-${index + 1}`
  assertHallwayIntentionId(id)

  return {
    id,
    label: readHallwayString(value.label, 'move label', { required: true }),
    status: normalizeHallwayMoveStatus(value.status),
    ...readOptionalHallwayStringProperty(value.taskCardId, 'taskCardId'),
    ...readOptionalHallwayStringProperty(value.threadRootId, 'threadRootId'),
    ...readOptionalHallwayStringProperty(value.doingSummary, 'doingSummary'),
    ...readOptionalHallwayStringProperty(value.resultSummary, 'resultSummary'),
    ...readOptionalHallwayStringProperty(value.resultText, 'resultText'),
    ...readOptionalHallwayStringProperty(value.completedAt, 'completedAt'),
    ...readOptionalHallwayStringProperty(value.resultViewedAt, 'resultViewedAt'),
  }
}

function normalizeHallwayMoves({ moves, firstMove, execution }) {
  if (moves !== undefined && moves !== null) {
    if (!Array.isArray(moves)) {
      throw new Error('Hallway intention moves must be an array.')
    }

    const seenMoveIds = new Set()
    return moves.map((move, index) => {
      const normalizedMove = normalizeHallwayMove(move, index)
      if (seenMoveIds.has(normalizedMove.id)) {
        throw new Error('Hallway intention moves contain a duplicate id.')
      }
      seenMoveIds.add(normalizedMove.id)
      return normalizedMove
    })
  }

  if (!execution) {
    return []
  }

  const label = readHallwayText(firstMove)
  if (!label) {
    return []
  }

  const legacyExecution =
    execution && typeof execution === 'object' && !Array.isArray(execution)
      ? normalizeHallwayIntentionExecutionProperty(execution).execution
      : null
  const legacyStatus =
    legacyExecution?.status === 'doing'
      ? 'running'
      : legacyExecution?.status === 'found'
        ? 'completed'
        : legacyExecution?.status === 'failed'
          ? 'failed'
          : 'pending'

  return [
    {
      id: 'first-move',
      label,
      status: legacyStatus,
      ...(legacyExecution?.taskCardId
        ? { taskCardId: legacyExecution.taskCardId }
        : {}),
      ...(legacyExecution?.threadRootId
        ? { threadRootId: legacyExecution.threadRootId }
        : {}),
      ...(legacyExecution?.doingSummary
        ? { doingSummary: legacyExecution.doingSummary }
        : {}),
      ...(legacyExecution?.foundSummary
        ? { resultSummary: legacyExecution.foundSummary }
        : {}),
      ...(legacyExecution?.resultViewedAt
        ? { resultViewedAt: legacyExecution.resultViewedAt }
        : {}),
    },
  ]
}

function normalizeHallwayIntentionExecutionProperty(value) {
  if (value === undefined || value === null) {
    return {}
  }

  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Hallway intention execution must be an object.')
  }

  const status = readHallwayString(value.status, 'intention execution status', {
    required: true,
  })
  if (!HALLWAY_INTENTION_EXECUTION_STATUSES.includes(status)) {
    throw new Error('Hallway intention execution status is invalid.')
  }

  return {
    execution: {
      status,
      ...readOptionalHallwayStringProperty(value.taskCardId, 'taskCardId'),
      ...readOptionalHallwayStringProperty(value.threadRootId, 'threadRootId'),
      ...readOptionalHallwayStringProperty(value.doingSummary, 'doingSummary'),
      ...readOptionalHallwayStringProperty(value.foundSummary, 'foundSummary'),
      ...readOptionalHallwayStringProperty(value.resultViewedAt, 'resultViewedAt'),
    },
  }
}

function normalizeHallwayIntentionStatus(status) {
  if (status === 'open') {
    return 'held'
  }
  if (status === 'closed') {
    return 'done'
  }
  const normalizedStatus = readHallwayString(status, 'intention status', {
    required: true,
  })
  if (!HALLWAY_INTENTION_STATUSES.includes(normalizedStatus)) {
    throw new Error('Hallway intention status must be held or done.')
  }
  return normalizedStatus
}

function normalizeHallwayDetails(value) {
  if (value === undefined || value === null) {
    return []
  }
  if (!Array.isArray(value)) {
    throw new Error('Hallway intention details must be an array.')
  }

  return value.map((detail) =>
    readHallwayString(detail, 'intention detail', { required: true }),
  )
}

export function normalizeHallwayDocument(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Hallway needs an intentions document.')
  }

  const intentionsByIdInput = value.intentionsById
  const intentionOrderInput = value.intentionOrder
  if (
    !intentionsByIdInput ||
    typeof intentionsByIdInput !== 'object' ||
    Array.isArray(intentionsByIdInput) ||
    !Array.isArray(intentionOrderInput)
  ) {
    throw new Error('Hallway intentions document has an invalid shape.')
  }

  const intentionsById = {}
  for (const [id, intention] of Object.entries(intentionsByIdInput)) {
    assertHallwayIntentionId(id)
    intentionsById[id] = normalizeHallwayIntention(intention, id)
  }

  const seenOrderIds = new Set()
  const intentionOrder = []
  for (const id of intentionOrderInput) {
    if (typeof id !== 'string') {
      throw new Error('Hallway intention order contains an invalid id.')
    }
    assertHallwayIntentionId(id)
    if (!intentionsById[id]) {
      throw new Error('Hallway intention order references an unknown id.')
    }
    if (seenOrderIds.has(id)) {
      throw new Error('Hallway intention order contains a duplicate id.')
    }
    seenOrderIds.add(id)
    intentionOrder.push(id)
  }

  if (intentionOrder.length !== Object.keys(intentionsById).length) {
    throw new Error('Hallway intention order must include every intention id.')
  }

  return { intentionsById, intentionOrder }
}

export function normalizeHallwayPatch(rawPatch) {
  if (!Array.isArray(rawPatch)) {
    throw new Error('Hallway returned an invalid JSON Patch.')
  }

  return rawPatch.map((operation) => {
    if (!operation || typeof operation !== 'object' || Array.isArray(operation)) {
      throw new Error('Hallway returned an invalid JSON Patch operation.')
    }

    if (!HALLWAY_JSON_PATCH_OPS.includes(operation.op)) {
      throw new Error('Hallway returned an unsupported JSON Patch operation.')
    }

    const path = typeof operation.path === 'string' ? operation.path : ''
    if (!path) {
      throw new Error('Hallway returned a JSON Patch operation without a path.')
    }

    if (operation.op !== 'remove' && !Object.hasOwn(operation, 'value')) {
      throw new Error('Hallway returned a JSON Patch operation without a value.')
    }

    validateHallwayPatchPath(operation.op, path)
    const normalizedOperation = {
      op: operation.op,
      path,
    }
    if (operation.op !== 'remove') {
      normalizedOperation.value = operation.value
    }
    return normalizedOperation
  })
}

export function applyHallwayPatch(document, patch) {
  const patchToApply = jsonpatch.deepClone(patch)
  const result = jsonpatch.applyPatch(document, patchToApply, true, false, true)
  return normalizeHallwayDocument(result.newDocument)
}

function validateHallwayPatchPath(op, pointerPath) {
  const parts = pointerPath.split('/')
  if (parts[0] !== '') {
    throw new Error('Hallway returned an invalid JSON Patch path.')
  }

  if (op === 'add' && parts.length === 3 && parts[1] === 'intentionsById') {
    assertHallwayIntentionId(jsonpatch.unescapePathComponent(parts[2]))
    return
  }

  if (op === 'add' && parts.length === 3 && parts[1] === 'intentionOrder') {
    const index = parts[2]
    if (index === '-' || /^\d+$/.test(index)) {
      return
    }
  }

  if (
    op === 'add' &&
    parts.length === 5 &&
    parts[1] === 'intentionsById' &&
    parts[3] === 'details'
  ) {
    assertHallwayIntentionId(jsonpatch.unescapePathComponent(parts[2]))
    if (parts[4] === '-' || /^\d+$/.test(parts[4])) {
      return
    }
  }

  if (op === 'remove' && parts.length === 3 && parts[1] === 'intentionsById') {
    assertHallwayIntentionId(jsonpatch.unescapePathComponent(parts[2]))
    return
  }

  if (op === 'remove' && parts.length === 3 && parts[1] === 'intentionOrder') {
    if (/^\d+$/.test(parts[2])) {
      return
    }
  }

  if (op === 'replace' && parts.length === 4 && parts[1] === 'intentionsById') {
    assertHallwayIntentionId(jsonpatch.unescapePathComponent(parts[2]))
    if (HALLWAY_PATCH_REPLACE_FIELDS.includes(parts[3])) {
      return
    }
  }

  throw new Error('Hallway returned a JSON Patch path outside the intentions document.')
}
