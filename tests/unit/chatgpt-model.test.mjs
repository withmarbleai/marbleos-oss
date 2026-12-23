import assert from 'node:assert/strict'
import test from 'node:test'

import { loadChatGptModels, selectChatGptModel } from '../../shared/chatgpt-model.js'

const resource = 'https://api.openai.com/v1'
const available = [
  { visibility: 'list', slug: 'z-1', display_name: 'Zed' },
  { visibility: 'hidden', slug: 'internal', display_name: 'Internal' },
  { visibility: 'list', slug: 'a-2', display_name: 'Alpha' },
]

test('model discovery uses the account token and preserves the visible server order', async () => {
  const choices = await loadChatGptModels(resource, 'account-one', async (url, options) => {
    assert.equal(url, resource + '/models')
    assert.equal(options.headers.Authorization, 'Bearer account-one')
    return Response.json({ models: available })
  })
  assert.deepEqual(choices, [
    { slug: 'z-1', displayName: 'Zed' },
    { slug: 'a-2', displayName: 'Alpha' },
  ])
  assert.equal(selectChatGptModel(choices), 'z-1')
  assert.equal(selectChatGptModel(choices, 'a-2'), 'a-2')
  assert.equal(selectChatGptModel(choices, 'internal'), null)
})

test('a second account uses its own choices without silently replacing an unavailable selection', async () => {
  const choices = await loadChatGptModels(resource, 'account-two', async () =>
    Response.json({ models: [available[2]] }),
  )
  assert.equal(selectChatGptModel(choices), 'a-2')
  assert.equal(selectChatGptModel(choices, 'z-1'), null)
})

test('failed, empty and malformed catalogs cannot produce model choices', async () => {
  await assert.rejects(loadChatGptModels(resource, 'token', async () =>
    new Response(null, { status: 403 })), /403/)
  for (const result of [{}, { models: [available[1]] }, { models: [{ visibility: 'list' }] }]) {
    await assert.rejects(loadChatGptModels(resource, 'token', async () => Response.json(result)))
  }
})
