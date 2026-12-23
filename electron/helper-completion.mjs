import { EventSourceParserStream } from 'eventsource-parser/stream'
import { CHATGPT_USAGE_LIMIT_MESSAGE } from '../shared/codex-run-events.js'
import { OPENAI_RESOURCE } from './chatgpt-plan.mjs'

const OPENAI_RESPONSES = OPENAI_RESOURCE + '/responses'
const ANTHROPIC_MESSAGES = 'https://api.anthropic.com/v1/messages'

// The two providers require a top-level object. Preserve the array contract
// used by preview actions and keyword detection when reading the response.
function buildResponseFormat(responseSchema) {
  let strict = true
  function convert({ properties, items, anyOf, ...schema }) {
    delete schema.propertyOrdering
    if (properties) {
      const names = Object.keys(properties)
      if (names.some((name) => !schema.required?.includes(name))) strict = false
      schema.properties = Object.fromEntries(names.map((name) => [name, convert(properties[name])]))
      schema.additionalProperties = false
    }
    if (items) schema.items = convert(items)
    if (anyOf) schema.anyOf = anyOf.map(convert)
    return schema
  }

  const array = responseSchema.type === 'array'
  const schema = convert(array
    ? { type: 'object', properties: { items: responseSchema }, required: ['items'] }
    : responseSchema)
  return { schema, strict, array }
}

function buildContent(user, contextFiles, claude) {
  const text = (value) => ({ type: claude ? 'text' : 'input_text', text: value })
  const parts = [text(user)]
  for (const { mimeType, data, fileName, relativePath } of contextFiles) {
    if (typeof data !== 'string' || !mimeType || !fileName) throw new Error('Incomplete attachment.')
    const label = relativePath || fileName
    if (mimeType.startsWith('text/') || mimeType === 'application/json') {
      parts.push(text(JSON.stringify({
        path: label,
        content: Buffer.from(data, 'base64').toString('utf8'),
      })))
      continue
    }

    if (!data) throw new Error('Incomplete attachment.')
    const image = mimeType.startsWith('image/')
    if (!image && mimeType !== 'application/pdf') {
      throw new Error(`Unsupported attachment type: ${mimeType}.`)
    }
    parts.push(text(label))
    if (claude) {
      parts.push({
        type: image ? 'image' : 'document',
        source: { type: 'base64', media_type: mimeType, data },
      })
    } else {
      const url = `data:${mimeType};base64,${data}`
      parts.push(image
        ? { type: 'input_image', image_url: url }
        : { type: 'input_file', filename: fileName, file_data: url })
    }
  }
  return parts
}

function planError(code) {
  switch (code) {
    case 'subscription_sharing_usage_limit_exceeded':
      return Object.assign(new Error(CHATGPT_USAGE_LIMIT_MESSAGE), { code })
    case 'subscription_sharing_user_not_eligible':
      return new Error('ChatGPT plan access is unavailable for this account or workspace.')
    case 'subscription_sharing_usage_unavailable':
      return new Error('ChatGPT could not check plan usage. Please try again later.')
    default:
      return null
  }
}

async function readOpenAiResponse(body) {
  const stream = body
    .pipeThrough(new TextDecoderStream())
    .pipeThrough(new EventSourceParserStream())
  let text = ''
  const commentary = new Set()
  for await (const { data } of stream) {
    const event = JSON.parse(data)
    if (event.type === 'response.output_item.added' && event.item.phase === 'commentary') {
      commentary.add(event.output_index)
    } else if (event.type === 'response.output_text.delta') {
      if (!commentary.has(event.output_index)) text += event.delta
    } else if (event.type === 'response.completed') {
      return {
        text,
        model: event.response.model,
        finishReason: event.response.status,
        usageMetadata: event.response.usage,
      }
    } else if (event.type === 'response.failed' || event.type === 'error') {
      const code = event.response?.error?.code ?? event.code
      throw planError(code) ?? new Error(`OpenAI request failed${code ? ' (' + code + ')' : ''}.`)
    } else if (event.type === 'response.incomplete') {
      throw new Error('OpenAI returned an incomplete response.')
    } else if (event.type === 'response.refusal.delta') {
      throw new Error('OpenAI declined the request.')
    }
  }
  throw new Error('OpenAI disconnected before completing the response.')
}

function readClaudeResponse(message, format) {
  const expectedReason = format ? 'tool_use' : 'end_turn'
  if (message.stop_reason !== expectedReason) {
    throw new Error(`Claude ended the request with ${message.stop_reason}.`)
  }
  const text = format
    ? JSON.stringify(message.content.find((item) =>
        item.type === 'tool_use' && item.name === 'result')?.input)
    : message.content.filter((item) => item.type === 'text').map((item) => item.text).join('')
  return {
    text,
    model: message.model,
    finishReason: message.stop_reason,
    usageMetadata: message.usage,
  }
}

export async function requestProviderCompletion(
  { providerId, model, credential },
  {
    user, system, responseSchema, jsonMode = true, contextFiles = [],
    maxTokens, thinkingConfig, signal, timeoutMs = 120_000,
  },
  send = fetch,
) {
  signal?.throwIfAborted()
  if (!['marble', 'openai', 'claude'].includes(providerId) || !model) {
    throw new Error('Select an AI provider and model in Settings.')
  }
  if (!credential) throw new Error('Connect your AI provider in Settings.')
  if (!user?.trim()) throw new Error('An AI helper needs a user message.')
  if (jsonMode && !responseSchema) throw new Error('JSON output needs a response schema.')

  const claude = providerId === 'claude'
  const format = jsonMode ? buildResponseFormat(responseSchema) : null
  const content = buildContent(user, contextFiles, claude)
  const messages = [{ role: 'user', content }]
  const headers = { 'Content-Type': 'application/json' }
  let body
  if (claude) {
    headers['x-api-key'] = credential
    headers['anthropic-version'] = '2023-06-01'
    body = { model, system, messages, max_tokens: maxTokens ?? 16_384 }
    if (format) {
      // Use the schema as a single tool input. No external tool is executed.
      body.tools = [{ name: 'result', input_schema: format.schema }]
      body.tool_choice = { type: 'tool', name: 'result', disable_parallel_tool_use: true }
    }
  } else {
    headers.Authorization = `Bearer ${credential}`
    body = { model, instructions: system, input: messages, stream: true, store: false }
    if (format) {
      body.text = {
        format: { type: 'json_schema', name: 'result', schema: format.schema, strict: format.strict },
      }
    }
    if (providerId === 'openai' && maxTokens) body.max_output_tokens = maxTokens
    if (thinkingConfig) body.reasoning = { effort: thinkingConfig.thinkingLevel.toLowerCase() }
  }

  const deadline = AbortSignal.timeout(timeoutMs)
  const response = await send(claude ? ANTHROPIC_MESSAGES : OPENAI_RESPONSES, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    redirect: 'error',
  })
  if (!response.ok) {
    // Provider error bodies may echo credentials. Keep them out of logs.
    if (providerId === 'marble' && response.headers.get('content-type')?.includes('application/json')) {
      const error = planError((await response.json()).error?.code)
      if (error) throw error
    } else {
      await response.body?.cancel()
    }
    throw new Error(`${claude ? 'Claude' : 'OpenAI'} request failed (HTTP ${response.status}).`)
  }

  const result = claude
    ? readClaudeResponse(await response.json(), format)
    : await readOpenAiResponse(response.body)
  if (!result.text?.trim()) throw new Error('The model returned an empty response.')
  if (format) {
    const parsed = JSON.parse(result.text)
    if (format.array) {
      if (!Array.isArray(parsed?.items)) throw new Error('The model returned an invalid list.')
      result.text = JSON.stringify(parsed.items)
    }
  }
  return result
}
