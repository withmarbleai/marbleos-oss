import assert from 'node:assert/strict'
import test from 'node:test'

import {
  TALK_MODE_DIRECT_RUN_METADATA_RESPONSE_SCHEMA,
  formatTalkModeDirectRunMetadataUserPrompt,
} from '../../electron/prompts/talk-mode-prompts.mjs'

test('direct Talk run metadata keeps the executable message outside its response', () => {
  const message = 'Compare these invoices and tell me which totals do not match.'
  const prompt = formatTalkModeDirectRunMetadataUserPrompt({
    message,
    taskContextSection: 'DISCUSSION THAT PRODUCED THIS TASK:\nUser: Use June invoices.',
  })

  assert.match(prompt, /Use June invoices/)
  assert.ok(prompt.includes(message))
  assert.deepEqual(
    Object.keys(TALK_MODE_DIRECT_RUN_METADATA_RESPONSE_SCHEMA.properties),
    ['label', 'summary'],
  )
  assert.equal(
    Object.hasOwn(TALK_MODE_DIRECT_RUN_METADATA_RESPONSE_SCHEMA.properties, 'prompt'),
    false,
  )
})
