export const APIFY_API_URL = 'https://api.apify.com/v2'
const APIFY_STORE_URL = `${APIFY_API_URL}/store`
const APIFY_REQUEST_TIMEOUT_MS = 15000
const EXCLUDED_PRICING_MODEL = 'FLAT_PRICE_PER_MONTH'
const MAX_CONNECTED_ACTOR_SCHEMA_BYTES = 32 * 1024

const COPIED_SCHEMA_FIELDS = [
  'type',
  'title',
  'format',
  'pattern',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'minLength',
  'maxLength',
  'minItems',
  'maxItems',
  'uniqueItems',
  'minProperties',
  'maxProperties',
  'const',
  'default',
]

function requireString(value, fieldName) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Apify Store returned an Actor without ${fieldName}.`)
  }
  return value.trim()
}

function readStoreActor(value) {
  const id = requireString(value?.id, 'an id')
  const name = requireString(value?.name, 'a name')
  const username = requireString(value?.username, 'a username')
  return {
    id,
    actorId: `${username}/${name}`,
    name,
    username,
    title: requireString(value?.title || name, 'a title'),
    description: typeof value?.description === 'string' ? value.description : '',
    pictureUrl: typeof value?.pictureUrl === 'string' ? value.pictureUrl : null,
    pricingModel:
      typeof value?.currentPricingInfo?.pricingModel === 'string'
        ? value.currentPricingInfo.pricingModel
        : null,
  }
}

async function readApifyJson(url) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(APIFY_REQUEST_TIMEOUT_MS),
  })
  const payload = await response.json()
  if (!response.ok) {
    throw new Error(payload?.error?.message || `Apify request failed with status ${response.status}.`)
  }
  return payload
}

export async function searchApifyStore(search) {
  const value = typeof search === 'string' ? search.trim().toLowerCase() : ''
  const query = new URLSearchParams({ limit: value ? '1000' : '50' })
  if (value) {
    query.set('search', value)
  } else {
    query.set('sortBy', 'popularity')
  }

  const payload = await readApifyJson(`${APIFY_STORE_URL}?${query}`)
  if (!Array.isArray(payload?.data?.items)) {
    throw new Error('Apify Store returned an invalid Actor list.')
  }

  return payload.data.items
    .map(readStoreActor)
    .filter((actor) => actor.pricingModel !== EXCLUDED_PRICING_MODEL)
}

function copySchemaNode(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {}
  }

  const result = {}
  for (const field of COPIED_SCHEMA_FIELDS) {
    const fieldValue = value[field]
    if (
      typeof fieldValue === 'string' ||
      typeof fieldValue === 'number' ||
      typeof fieldValue === 'boolean' ||
      fieldValue === null
    ) {
      result[field] = fieldValue
    }
  }

  if (typeof value.description === 'string' && value.description.trim()) {
    result.description = value.description
  }
  if (Array.isArray(value.type)) {
    result.type = value.type.filter((entry) => typeof entry === 'string')
  }
  if (Array.isArray(value.enum)) {
    result.enum = value.enum
  }
  if (Array.isArray(value.required)) {
    result.required = value.required.filter((entry) => typeof entry === 'string')
  }
  if (value.properties && typeof value.properties === 'object' && !Array.isArray(value.properties)) {
    result.properties = Object.fromEntries(
      Object.entries(value.properties).map(([name, schema]) => [name, copySchemaNode(schema)]),
    )
  }
  if (value.items && typeof value.items === 'object') {
    result.items = Array.isArray(value.items)
      ? value.items.map(copySchemaNode)
      : copySchemaNode(value.items)
  }
  for (const field of ['allOf', 'anyOf', 'oneOf']) {
    if (Array.isArray(value[field])) {
      result[field] = value[field].map(copySchemaNode)
    }
  }
  if (typeof value.additionalProperties === 'boolean') {
    result.additionalProperties = value.additionalProperties
  } else if (value.additionalProperties && typeof value.additionalProperties === 'object') {
    result.additionalProperties = copySchemaNode(value.additionalProperties)
  }
  for (const field of ['$defs', 'definitions']) {
    if (value[field] && typeof value[field] === 'object' && !Array.isArray(value[field])) {
      result[field] = Object.fromEntries(
        Object.entries(value[field]).map(([name, schema]) => [name, copySchemaNode(schema)]),
      )
    }
  }

  return result
}

export function compactApifyInputSchema(value) {
  const schema = copySchemaNode(value)
  if (Buffer.byteLength(JSON.stringify(schema), 'utf8') > MAX_CONNECTED_ACTOR_SCHEMA_BYTES) {
    throw new Error('This Apify Actor has an input schema that is too large to connect safely.')
  }
  return schema
}

export async function connectApifyStoreActor(actor) {
  const storeActor = readStoreActor(actor)
  const payload = await readApifyJson(
    `${APIFY_API_URL}/actors/${encodeURIComponent(storeActor.id)}/builds/default`,
  )
  if (typeof payload?.data?.inputSchema !== 'string') {
    throw new Error('This Apify Actor does not expose an input schema.')
  }

  let inputSchema
  try {
    inputSchema = JSON.parse(payload.data.inputSchema)
  } catch {
    throw new Error('This Apify Actor exposes an invalid input schema.')
  }
  if (!inputSchema || typeof inputSchema !== 'object' || Array.isArray(inputSchema)) {
    throw new Error('This Apify Actor does not expose an object input schema.')
  }

  return {
    ...storeActor,
    inputSchema: compactApifyInputSchema(inputSchema),
  }
}

export function normalizeConnectedApifyActors(value) {
  if (!Array.isArray(value)) {
    return []
  }

  const actors = []
  const actorIds = new Set()
  for (const item of value) {
    try {
      const actor = readStoreActor(item)
      if (
        !item.inputSchema ||
        typeof item.inputSchema !== 'object' ||
        Array.isArray(item.inputSchema) ||
        actorIds.has(actor.actorId)
      ) {
        continue
      }
      actorIds.add(actor.actorId)
      actors.push({ ...actor, inputSchema: compactApifyInputSchema(item.inputSchema) })
    } catch {
      continue
    }
  }
  return actors
}
