import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { requestProviderCompletion } from '../../electron/helper-completion.mjs'
import {
  configureHelperProvider, getHelperConnection, requestHelperCompletion,
} from '../../electron/helper-provider.mjs'
import {
  initializeProviderCredentials, setProviderKey, updateChatGptCredentials,
} from '../../electron/provider-credentials.mjs'
import { TALK_MODE_REPLY_RESPONSE_SCHEMA } from '../../electron/prompts/talk-mode-prompts.mjs'

const plan = { providerId: 'marble', credential: 'test-plan-token', model: 'plan-model' }
const claude = { providerId: 'claude', credential: 'test-claude-key', model: 'claude-model' }
const plain = { system: 'Preview', user: 'Make HTML', jsonMode: false }
const arraySchema = { type: 'array', items: { type: 'string' }, maxItems: 3 }
const files = [
  { fileName: 'example.txt', relativePath: 'notes/example.txt', mimeType: 'text/plain', data: 'YWJj' },
  { fileName: 'image.png', relativePath: 'image.png', mimeType: 'image/png', data: 'iVBORw==' },
  { fileName: 'file.pdf', relativePath: 'dir/file.pdf', mimeType: 'application/pdf', data: 'JVBERg==' },
]

function events(...values) {
  const bytes = new TextEncoder().encode(values
    .map((value) => `event: ${value.type}\r\ndata: ${JSON.stringify(value)}\r\n\r\n`)
    .join(''))
  return new Response(new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += 7) controller.enqueue(bytes.slice(i, i + 7))
      controller.close()
    },
  }))
}

function delta(text) {
  return { type: 'response.output_text.delta', delta: text }
}

const completed = {
  type: 'response.completed',
  response: { model: 'served-model', status: 'completed', usage: { input_tokens: 44 } },
}

test('switching helper providers uses only the selected credential and respects removal', async (t) => {
  const userDataPath = await mkdtemp(path.join(os.tmpdir(), 'helper-provider-'))
  t.after(() => rm(userDataPath, { recursive: true, force: true }))
  await initializeProviderCredentials({
    safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s) },
    userDataPath,
  })
  await setProviderKey('openai', 'test-key')
  await setProviderKey('claude', claude.credential)
  await updateChatGptCredentials((state) => {
    state.activeId = 'test-client'
    state.accounts = [{
      clientId: state.activeId,
      tokens: {
        accessToken: plan.credential,
        expiresAt: Date.now() + 3_600_000,
        scopes: ['chatgpt.tokens.use.direct'],
      },
    }]
  })
  let selected = { providerId: 'openai', model: 'key-model' }
  configureHelperProvider(() => selected)
  const sent = []
  let limitReached = false
  t.mock.method(globalThis, 'fetch', async (_url, { headers, body }) => {
    sent.push([JSON.parse(body).model, headers.Authorization, headers['x-api-key']])
    if (limitReached) {
      return Response.json({
        error: { code: 'subscription_sharing_usage_limit_exceeded' },
      }, { status: 429 })
    }
    if (headers['x-api-key']) {
      return Response.json({ content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' })
    }
    return events(delta('ok'), completed)
  })
  const ask = () => requestHelperCompletion(getHelperConnection(), plain)
  await ask()
  selected = plan
  await ask()
  selected = claude
  await ask()
  await setProviderKey('claude', '')
  await assert.rejects(ask(), /Connect/)
  assert.deepEqual(sent, [
    ['key-model', 'Bearer test-key', undefined],
    [plan.model, 'Bearer test-plan-token', undefined],
    [claude.model, undefined, 'test-claude-key'],
  ])
  selected = plan
  limitReached = true
  await assert.rejects(ask(), /chatgpt\.com\/settings\/usage/)
  await assert.rejects(ask(), /chatgpt\.com\/settings\/usage/)
  assert.equal(sent.length, 4)
})

test('ChatGPT sends stateless multimodal input and waits for the completed event', async () => {
  const request = { ...plain, contextFiles: files, maxTokens: 400 }
  const result = await requestProviderCompletion(plan, request, async (url, init) => {
    assert.equal(url, 'https://api.openai.com/v1/responses')
    assert.equal(init.headers.Authorization, 'Bearer test-plan-token')
    assert.equal(init.headers['x-api-key'], undefined)
    const body = JSON.parse(init.body)
    assert.deepEqual(body, {
      model: plan.model,
      instructions: 'Preview',
      store: false,
      stream: true,
      input: [{
        role: 'user',
        content: [
          { type: 'input_text', text: 'Make HTML' },
          { type: 'input_text', text: '{"path":"notes/example.txt","content":"abc"}' },
          { type: 'input_text', text: 'image.png' },
          { type: 'input_image', image_url: 'data:image/png;base64,iVBORw==' },
          { type: 'input_text', text: 'dir/file.pdf' },
          { type: 'input_file', filename: 'file.pdf', file_data: 'data:application/pdf;base64,JVBERg==' },
        ],
      }],
    })
    return events(
      { type: 'response.output_item.added', output_index: 0, item: { phase: 'commentary' } },
      { ...delta('Preparing...'), output_index: 0 },
      delta('<p>'), delta('caf\u00e9</p>'), completed,
    )
  })
  assert.equal(result.text, '<p>caf\u00e9</p>')
  assert.equal(result.model, 'served-model')
  assert.deepEqual(result.usageMetadata, { input_tokens: 44 })
})

test('empty text and JSON files retain their paths next to nonempty files for every provider', async () => {
  const contextFiles = [
    { fileName: 'a.txt', relativePath: 'folder/a.txt', mimeType: 'text/plain', data: '' },
    { fileName: 'b.json', relativePath: 'folder/b.json', mimeType: 'application/json', data: '' },
    files[0],
  ]
  for (const connection of [plan, { ...plan, providerId: 'openai' }, claude]) {
    await requestProviderCompletion(connection, { ...plain, contextFiles }, async (_url, init) => {
      const body = JSON.parse(init.body)
      const messages = connection === claude ? body.messages : body.input
      assert.deepEqual(messages[0].content.slice(1).map((part) => JSON.parse(part.text)), [
        { path: 'folder/a.txt', content: '' },
        { path: 'folder/b.json', content: '' },
        { path: 'notes/example.txt', content: 'abc' },
      ])
      return connection === claude
        ? Response.json({ content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' })
        : events(delta('ok'), completed)
    })
  }
})

test('OpenAI key requests use the configured model and preserve list outputs', async () => {
  const key = { providerId: 'openai', model: 'key-model', credential: 'test-openai-key' }
  const result = await requestProviderCompletion(key, {
    user: 'Keywords',
    responseSchema: arraySchema,
    maxTokens: 300,
  }, async (_url, init) => {
    assert.equal(init.headers.Authorization, 'Bearer test-openai-key')
    const body = JSON.parse(init.body)
    assert.equal(body.model, 'key-model')
    assert.equal(body.max_output_tokens, 300)
    assert.equal(body.text.format.strict, true)
    assert.deepEqual(body.text.format.schema.properties.items, arraySchema)
    return events(delta('{"items":["a","b"]}'), completed)
  })
  assert.deepEqual(JSON.parse(result.text), ['a', 'b'])
})

test('Talk preserves optional fields in its nested action schema', async () => {
  const output = { reply: 'Hi', action: { type: 'none' } }
  await requestProviderCompletion(plan, {
    user: 'Hi',
    responseSchema: TALK_MODE_REPLY_RESPONSE_SCHEMA,
  }, async (_url, init) => {
    const { schema, strict } = JSON.parse(init.body).text.format
    const task = schema.properties.action.anyOf.find((variant) => variant.properties.task)
    const file = task.properties.task.properties.attachedFiles.items
    assert.equal(file.additionalProperties, false)
    assert.ok(file.properties.mimeType)
    assert.equal(file.required.includes('mimeType'), false)
    assert.equal(file.propertyOrdering, undefined)
    assert.equal(strict, false)
    return events(delta(JSON.stringify(output)), completed)
  })
})

test('Claude receives the selected key and file bytes and returns a structured result', async () => {
  const request = { user: 'Keywords', responseSchema: arraySchema, contextFiles: files, maxTokens: 500 }
  const result = await requestProviderCompletion(claude, request, async (url, init) => {
    assert.equal(url, 'https://api.anthropic.com/v1/messages')
    assert.equal(init.headers.Authorization, undefined)
    assert.equal(init.headers['x-api-key'], 'test-claude-key')
    const body = JSON.parse(init.body)
    assert.equal(body.model, claude.model)
    assert.equal(body.max_tokens, 500)
    assert.equal(body.tool_choice.name, body.tools[0].name)
    const { content } = body.messages[0]
    assert.equal(JSON.parse(content[1].text).content, 'abc')
    assert.deepEqual(content[3], {
      type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw==' },
    })
    assert.deepEqual(content[5], {
      type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'JVBERg==' },
    })
    return Response.json({
      content: [{ type: 'tool_use', name: 'result', input: { items: ['test'] } }],
      stop_reason: 'tool_use',
      model: 'claude-model',
    })
  })
  assert.equal(result.text, '["test"]')
})

test('Claude returns raw HTML for previews and rejects truncated replies', async () => {
  const send = (stop_reason) => async (_url, init) => {
    assert.equal(JSON.parse(init.body).tools, undefined)
    return Response.json({ content: [{ type: 'text', text: '<html></html>' }], stop_reason })
  }
  const result = await requestProviderCompletion(claude, plain, send('end_turn'))
  assert.equal(result.text, '<html></html>')
  await assert.rejects(requestProviderCompletion(claude, plain, send('max_tokens')), /max_tokens/)
})

test('an interrupted, incomplete or failed stream never returns partial output', async () => {
  for (const [terminal, reason] of [
    [[], /disconnected/],
    [[{ type: 'response.incomplete' }], /incomplete/],
    [[{ type: 'response.failed', response: { error: { code: 'subscription_sharing_usage_limit_exceeded' } } }], /chatgpt\.com\/settings\/usage/],
    [[{ type: 'error', code: 'rate_limit_exceeded' }], /rate_limit_exceeded/],
  ]) {
    await assert.rejects(
      requestProviderCompletion(plan, plain, async () => events(delta('partial'), ...terminal)),
      reason,
    )
  }
})

test('missing credentials, cancellation and invalid attachments stop before network access', async () => {
  const send = () => assert.fail('Unexpected provider request')
  await assert.rejects(
    requestProviderCompletion({ ...claude, credential: null }, plain, send), /Connect/,
  )
  await assert.rejects(
    requestProviderCompletion(plan, { ...plain, signal: AbortSignal.abort() }, send), { name: 'AbortError' },
  )
  const invalidFile = { ...files[0], mimeType: 'audio/mpeg' }
  for (const file of [{ ...files[0], data: undefined }, { ...files[1], data: '' }, { ...files[2], data: '' }]) {
    await assert.rejects(
      requestProviderCompletion(plan, { ...plain, contextFiles: [file] }, send), /Incomplete attachment/,
    )
  }
  await assert.rejects(
    requestProviderCompletion(plan, { ...plain, contextFiles: [invalidFile] }, send), /Unsupported/,
  )
})

test('HTTP failures do not leak provider error bodies or try a different provider', async () => {
  let count = 0
  await assert.rejects(requestProviderCompletion(plan, plain, async () => {
    count++
    return new Response(plan.credential, { status: 401 })
  }), { message: 'OpenAI request failed (HTTP 401).' })
  assert.equal(count, 1)
})
