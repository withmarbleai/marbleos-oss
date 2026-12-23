import {
  applyHallwayPatch,
  normalizeHallwayPatch,
} from './document.mjs'

function readCurrentIntentionId(value, document) {
  if (value === null) {
    return null
  }
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('Hallway returned an invalid current intention id.')
  }

  const intentionId = value.trim()
  if (!Object.hasOwn(document.intentionsById, intentionId)) {
    throw new Error('Hallway returned a current intention id that does not exist.')
  }
  return intentionId
}

export function normalizeHallwayPatchResult(rawResult, document) {
  const patch = normalizeHallwayPatch(rawResult?.patch)
  const nextDocument = applyHallwayPatch(document, patch)
  const focusIntentionId =
    typeof rawResult?.focusIntentionId === 'string' &&
    Object.hasOwn(nextDocument.intentionsById, rawResult.focusIntentionId)
      ? rawResult.focusIntentionId
      : ''
  const currentIntentionId = readCurrentIntentionId(
    rawResult?.currentIntentionId,
    nextDocument,
  )

  return {
    patch,
    focusIntentionId,
    currentIntentionId,
    document: nextDocument,
  }
}
