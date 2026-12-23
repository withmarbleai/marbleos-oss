import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import {
  compactApifyInputSchema,
  searchApifyStore,
} from '../../electron/apify-store.mjs'
import {
  createCuratedApifyMcpServer,
  limitGenericApifyActorResult,
  readConnectedApifyActorsFromSettings,
} from '../../electron/apify-curated-app-mcp.mjs'
import { buildConnectedApifyActorsPrompt } from '../../electron/prompts/connected-apify-actors-prompt.mjs'

const CONNECTED_ACTOR = {
  id: 'actor-store-id',
  actorId: 'example/reviews-scraper',
  name: 'reviews-scraper',
  username: 'example',
  title: 'Reviews Scraper',
  description: 'Collect public reviews.',
  pictureUrl: null,
  pricingModel: 'PAY_PER_EVENT',
  inputSchema: {
    type: 'object',
    required: ['query'],
    properties: {
      query: {
        type: 'string',
        description: 'The place to search for.',
      },
    },
  },
}

test('Apify search keeps API-ranked matches beyond a local exact phrase match', async (t) => {
  const originalFetch = globalThis.fetch
  let requestUrl = ''
  globalThis.fetch = async (url) => {
    requestUrl = String(url)
    return new Response(
      JSON.stringify({
        data: {
          items: [
            {
              id: CONNECTED_ACTOR.id,
              name: CONNECTED_ACTOR.name,
              username: CONNECTED_ACTOR.username,
              title: 'Review collector for Google Maps',
              description: 'Collects location feedback.',
              currentPricingInfo: { pricingModel: 'PAY_PER_EVENT' },
            },
          ],
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }
  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const actors = await searchApifyStore('google places reviews')
  const parsedUrl = new URL(requestUrl)

  assert.equal(parsedUrl.searchParams.get('search'), 'google places reviews')
  assert.equal(parsedUrl.searchParams.get('limit'), '1000')
  assert.equal(parsedUrl.searchParams.has('sortBy'), false)
  assert.equal(actors.length, 1)
  assert.equal(actors[0].actorId, CONNECTED_ACTOR.actorId)
})

test('connected Actor schemas keep JSON Schema fields and drop Apify editor metadata', () => {
  const schema = compactApifyInputSchema({
    type: 'object',
    title: 'Review input',
    description: 'x'.repeat(400),
    schemaVersion: 1,
    properties: {
      query: {
        type: 'string',
        title: 'Search query',
        description: 'Location name',
        editor: 'textfield',
        default: 'coffee shops',
      },
    },
  })

  assert.equal(schema.title, 'Review input')
  assert.equal(schema.description, 'x'.repeat(400))
  assert.equal(schema.schemaVersion, undefined)
  assert.equal(schema.properties.query.editor, undefined)
  assert.equal(schema.properties.query.default, 'coffee shops')
})

test('connected Actor schemas reject content that remains too large after compaction', () => {
  const properties = Object.fromEntries(
    Array.from({ length: 500 }, (_, index) => [
      `field_${index}`,
      {
        type: 'string',
        enum: Array.from({ length: 20 }, (__, itemIndex) =>
          `value_${index}_${itemIndex}_${'x'.repeat(30)}`,
        ),
      },
    ]),
  )

  assert.throws(
    () => compactApifyInputSchema({ type: 'object', properties }),
    /input schema that is too large/,
  )
})

test('oversized Actor schemas fail explicitly instead of deleting descriptions', () => {
  assert.throws(
    () => compactApifyInputSchema({ type: 'object', description: 'x'.repeat(33 * 1024) }),
    /input schema that is too large/,
  )
})

test('connected Actor prompts preserve full titles and descriptions', () => {
  const actor = { ...CONNECTED_ACTOR, title: 'Full title. '.repeat(30), description: 'Full description. '.repeat(100) }
  const prompt = buildConnectedApifyActorsPrompt([actor])
  const [context] = JSON.parse(prompt.split('\n').at(-1))
  assert.equal(context.title, actor.title)
  assert.equal(context.description, actor.description)
})

test('Codex prompt lists connected Actors without repeating their input schemas', () => {
  const prompt = buildConnectedApifyActorsPrompt([CONNECTED_ACTOR])
  const actorContext = JSON.parse(prompt.split('\n').at(-1))

  assert.deepEqual(actorContext, [
    {
      actorId: CONNECTED_ACTOR.actorId,
      title: CONNECTED_ACTOR.title,
      description: CONNECTED_ACTOR.description,
    },
  ])
  assert.match(prompt, /get_apify_actor_input_schema/)
  assert.doesNotMatch(prompt, /"inputSchema"/)
})

test('the shared Apify server omits custom Actor tools until an Actor is connected', () => {
  const server = createCuratedApifyMcpServer('', [])
  assert.ok(server._registeredTools.reddit)
  assert.equal(server._registeredTools.run_apify_actor, undefined)
  assert.equal(server._registeredTools.get_apify_actor_input_schema, undefined)
})

test('connected Actor MCP tools expose schemas on demand and reject other Actor IDs', async () => {
  const server = createCuratedApifyMcpServer('', [CONNECTED_ACTOR])
  const schemaTool = server._registeredTools.get_apify_actor_input_schema
  const runTool = server._registeredTools.run_apify_actor

  const schemaResult = await schemaTool.handler({ actorId: CONNECTED_ACTOR.actorId })
  assert.deepEqual(schemaResult.structuredContent, {
    actorId: CONNECTED_ACTOR.actorId,
    inputSchema: CONNECTED_ACTOR.inputSchema,
  })
  await assert.rejects(
    runTool.handler(
      { actorId: 'other/not-connected', input: {}, maxItems: 1 },
      {},
    ),
    /is not connected/,
  )
})

test('connected Actors are read from the canonical settings schema', async (t) => {
  const temporaryDirectory = await fsp.mkdtemp(
    path.join(os.tmpdir(), 'marble-apify-settings-'),
  )
  const settingsPath = path.join(temporaryDirectory, 'settings.json')
  await fsp.writeFile(
    settingsPath,
    JSON.stringify({ connectedApifyActors: [CONNECTED_ACTOR] }),
    'utf8',
  )
  t.after(() => fsp.rm(temporaryDirectory, { recursive: true, force: true }))

  const actors = await readConnectedApifyActorsFromSettings(settingsPath)
  assert.equal(actors.length, 1)
  assert.equal(actors[0].actorId, CONNECTED_ACTOR.actorId)
  assert.deepEqual(actors[0].inputSchema, CONNECTED_ACTOR.inputSchema)
})

test('generic Actor results fit within one response copy', () => {
  const result = limitGenericApifyActorResult({
    actorId: CONNECTED_ACTOR.actorId,
    results: [
      { value: 'a'.repeat(5_000_000) },
      { value: 'b'.repeat(5_000_000) },
      { value: 'c'.repeat(5_000_000) },
    ],
  })

  assert.equal(result.results.length, 1)
  assert.equal(result.omittedItemCount, 2)
  assert.throws(
    () =>
      limitGenericApifyActorResult({
        actorId: CONNECTED_ACTOR.actorId,
        results: [{ value: 'x'.repeat(9_000_000) }],
      }),
    /first Apify result is too large/,
  )
})
