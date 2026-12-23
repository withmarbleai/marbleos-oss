import { APIFY_API_URL } from './apify-store.mjs'
import { APIFY_RUN_PATH, IMAGE_EDIT_PATH, IMAGE_GENERATION_PATH } from './marble-api-config.mjs'
import {
  getCuratedActorId,
  getRequiredProviderKey,
  MAX_CONNECTED_APIFY_ITEMS,
  MAX_CURATED_APIFY_ITEMS,
  SHARED_CURATED_APIFY_SERVER_NAME,
} from './curated-apify-apps.mjs'
import { getProviderKey } from './provider-credentials.mjs'

const APIFY_RUN_SECONDS = 180
const APIFY_WAIT_SECONDS = 60
const APIFY_ACTIVE_STATUSES = new Set(['READY', 'RUNNING', 'ABORTING', 'TIMING-OUT'])

// Previously selected tools can remain in saved tasks after a key is removed.
export function availableProviderTools(tools) {
  if (!Array.isArray(tools)) return []
  return tools.filter(tool => {
    const id = typeof tool === 'string' ? tool : tool?.id
    const server = tool?.serverName ?? tool?.mcpServerName ?? tool?.mcpServer?.name
    if (server === SHARED_CURATED_APIFY_SERVER_NAME) return Boolean(getProviderKey('apify'))
    if (server === 'marble_tools' && tool.name === 'generate_graphic_with_gpt_image') {
      return Boolean(getProviderKey('openai'))
    }
    const provider = getRequiredProviderKey(id)
    return !provider || Boolean(getProviderKey(provider))
  })
}

function requireKey(provider, name) {
  const key = getProviderKey(provider)
  if (!key) {
    throw new Error(`Add your ${name} API key in Settings to use this tool.`)
  }
  return key
}

async function requestJson(url, key, { signal, body, contentType }) {
  const response = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      ...(contentType ? { 'Content-Type': contentType } : {}),
    },
    redirect: 'error',
    body,
    signal,
  })
  if (!response.ok) {
    const errorBody = await response.json().catch(() => null)
    const message = response.status === 401
      ? 'The provider rejected the API key. Check it in Settings.'
      : errorBody?.error?.message || `Provider request failed (HTTP ${response.status}).`
    throw Object.assign(new Error(message), {
      statusCode: response.status,
      retryAfter: response.headers.get('retry-after'),
    })
  }
  return response.json()
}

function resolveActor({ appId, operation, actorId }, connectedActors) {
  if (appId !== 'apify-actor') {
    return getCuratedActorId(appId, operation)
  }
  if (operation !== 'run' || !connectedActors.some((actor) => actor.actorId === actorId)) {
    throw new Error(`Apify Actor ${actorId} is not connected.`)
  }
  return actorId
}

async function runActor(input, connectedActors, signal) {
  const { appId, operation, actorInput, maxItems } = input
  const actorId = resolveActor(input, connectedActors)
  const limit = appId === 'apify-actor' ? MAX_CONNECTED_APIFY_ITEMS : MAX_CURATED_APIFY_ITEMS
  if (!Number.isInteger(maxItems) || maxItems < 1 || maxItems > limit) {
    throw new Error(`maxItems must be an integer from 1 to ${limit}.`)
  }
  if (!actorInput || typeof actorInput !== 'object' || Array.isArray(actorInput)) {
    throw new Error('Apify Actor input must be an object.')
  }

  const key = requireKey('apify', 'Apify')
  const options = new URLSearchParams({
    timeout: String(APIFY_RUN_SECONDS),
    maxItems: String(maxItems),
    waitForFinish: String(APIFY_WAIT_SECONDS),
    forcePermissionLevel: 'LIMITED_PERMISSIONS',
  })
  if (appId === 'apify-actor' || appId === 'instagram-scraper') {
    options.set('maxTotalChargeUsd', '1')
  }

  // Start only once. If the first long poll ends, wait on the same paid run.
  const actor = encodeURIComponent(actorId.replace('/', '~'))
  const started = await requestJson(`${APIFY_API_URL}/actors/${actor}/runs?${options}`, key, {
    signal, body: JSON.stringify(actorInput), contentType: 'application/json',
  })
  let run = started?.data
  if (!run?.id) throw new Error('Apify did not return an Actor run ID.')
  const runId = run.id
  const runUrl = `${APIFY_API_URL}/actor-runs/${encodeURIComponent(runId)}`
  while (APIFY_ACTIVE_STATUSES.has(run?.status)) {
    const update = await requestJson(`${runUrl}?waitForFinish=${APIFY_WAIT_SECONDS}`, key, { signal })
    run = update?.data
    if (run?.id !== runId) throw new Error('Apify returned an unexpected Actor run ID.')
  }
  if (run?.status !== 'SUCCEEDED') {
    throw new Error(`Apify Actor ${actorId} ended with status ${run?.status} (run ${runId}).`)
  }
  const datasetId = run.defaultDatasetId
  if (!datasetId) throw new Error(`Apify run ${runId} did not return a dataset ID.`)
  const dataset = `${APIFY_API_URL}/datasets/${encodeURIComponent(datasetId)}/items`
  const results = await requestJson(`${dataset}?clean=true&limit=${maxItems}`, key, { signal })
  if (!Array.isArray(results)) throw new Error('Apify returned an invalid dataset.')
  return { appId, operation, actorId, runId, datasetId, results }
}

export async function handleToolRequest(path, body, signal, contentType, connectedActors = []) {
  if (path === APIFY_RUN_PATH) {
    const deadline = AbortSignal.timeout((APIFY_RUN_SECONDS + APIFY_WAIT_SECONDS) * 1000)
    return runActor(JSON.parse(body.toString('utf8')), connectedActors, AbortSignal.any([signal, deadline]))
  }
  if (path === IMAGE_GENERATION_PATH || path === IMAGE_EDIT_PATH) {
    // Preserve the original multipart boundary, file bytes, and order for edits.
    return requestJson(`https://api.openai.com${path}`, requireKey('openai', 'OpenAI'), {
      body, contentType, signal,
    })
  }
  throw new Error('Unknown local tool endpoint.')
}
