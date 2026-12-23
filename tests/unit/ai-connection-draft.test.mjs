import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildSavedAiConnectionDraft,
} from '../../src/lib/ai-connection-draft.ts'

test('a new connection offers ChatGPT without a saved API key', () => {
  const draft = buildSavedAiConnectionDraft(null)
  assert.equal(draft.providerId, 'marble')
  assert.equal(draft.openAiApiKey, '')
  assert.equal(draft.claudeApiKey, '')
})

test('editing a saved connection preserves the provider and Claude model without prefilling credentials', () => {
  for (const providerId of ['marble', 'openai', 'claude']) {
    const draft = buildSavedAiConnectionDraft({
      providerId,
      proxyModel: providerId === 'claude' ? 'custom-claude-model' : null,
    })
    assert.equal(draft.providerId, providerId)
    assert.equal(draft.openAiApiKey, '')
    assert.equal(draft.claudeApiKey, '')
    if (providerId === 'claude') assert.equal(draft.claudeModel, 'custom-claude-model')
  }
})
