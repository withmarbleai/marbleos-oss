import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildManagedComposioTurnContext,
  createManagedComposioTurnContext,
} from '../../electron/prompts/managed-composio-turn-context.mjs'

test('allows discovery even when no integrations are connected', () => {
  const prompt = buildManagedComposioTurnContext([])
  assert.match(prompt, /None\./)
  assert.match(prompt, /COMPOSIO_SEARCH_TOOLS/)
  assert.match(prompt, /including apps not connected yet/)
  assert.match(prompt, /Discovery does not connect an account/)
  assert.doesNotMatch(prompt, /Do not use the Composio MCP server/)
})

test('lists connected accounts without treating them as the discovery catalog', () => {
  const prompt = buildManagedComposioTurnContext(['gmail', 'reddit'])
  assert.match(prompt, /- gmail\n- reddit/)
  assert.match(prompt, /not the discovery catalog/)
  assert.doesNotMatch(prompt, /Only use Composio for/)
})

test('builds each turn from the current integration list', () => {
  const context = createManagedComposioTurnContext()
  context.setToolkitSlugs(['gmail'])
  const activeTurn = context.build()
  context.setToolkitSlugs(['reddit'])
  const nextTurn = context.build()

  assert.match(activeTurn, /gmail/)
  assert.doesNotMatch(activeTurn, /reddit/)
  assert.doesNotMatch(nextTurn, /gmail/)
  assert.match(nextTurn, /reddit/)

  context.clear()
  assert.match(context.build(), /None\./)
})
