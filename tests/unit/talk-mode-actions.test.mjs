import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildTalkModeReplyResponseSchema,
  talkModeCanAccessHolding,
} from '../../electron/prompts/talk-mode-prompts.mjs'

function getTalkActionTypes(composerMode) {
  const schema = buildTalkModeReplyResponseSchema(
    [{ id: 'task-1' }],
    [{ id: 'order-protein-powder' }],
    { intentionId: 'order-protein-powder' },
    true,
    composerMode,
  )
  return schema.properties.action.anyOf.map(
    (variant) => variant.properties.type.enum[0],
  )
}

test('Now accepts task actions and cannot access Holding', () => {
  assert.deepEqual(getTalkActionTypes('now'), [
    'none',
    'task',
    'card_update',
  ])
  assert.equal(talkModeCanAccessHolding(true, 'now'), false)
})

test('Later accepts Holding actions only when Holding is enabled', () => {
  assert.deepEqual(getTalkActionTypes('later'), [
    'holding_open',
    'holding_continue',
    'holding_patch',
  ])
  assert.equal(talkModeCanAccessHolding(true, 'later'), true)
  assert.equal(talkModeCanAccessHolding(false, 'later'), false)
})
