import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

import {
  CustomFeedWidgetRefreshInputSchema,
  CustomWidgetQuestionInputSchema,
  CustomWidgetRecommendationInputSchema,
  didCustomFeedWidgetUseSelectedConnection,
  getCustomFeedWidgetSelectedConnectionToolOutcome,
  getCustomFeedWidgetAssistantText,
  parseCustomFeedWidgetAssistantResponse,
  parseCustomFeedWidgetSubmittedResult,
  parseCustomWidgetQuestionAssistantResponse,
  parseCustomWidgetRecommendationAppendSubmission,
  parseCustomWidgetRecommendationSubmission,
  resolveCustomWidgetRecommendationIntegration,
  resolveCustomWidgetRecommendationIntegrations,
} from '../../electron/custom-feed-widget.mjs'
import {
  buildCustomFeedWidgetRefreshPrompt,
  buildCustomWidgetBuilderDeveloperInstructions,
  buildCustomWidgetBuilderDynamicTools,
  buildCustomWidgetExecutionDynamicTools,
  buildCustomWidgetQuestionPrompt,
  buildCustomWidgetRecommendationContext,
  buildCustomWidgetRecommendationDeveloperInstructions,
  buildCustomWidgetRecommendationDynamicTools,
} from '../../electron/prompts/custom-feed-widget-prompts.mjs'
import {
  INITIAL_RECOMMENDATION_STATE,
  recommendationReducer,
} from '../../src/components/talk-mode/widgets/custom-widget-recommendation-state.ts'

const UPDATED_AT = '2026-08-17T20:00:00.000Z'
const RUN_ID = '9f711bc3-8ccb-42ba-b33c-cb5997f832cb'
const BREVO_CONNECTION = {
  id: 'mcp_BrevoMCP',
  name: 'Brevo',
  mcpServerName: 'BrevoMCP',
}
const SHOPIFY_SALES_TEMPLATE = {
  id: 'shopify-sales-today',
  name: 'Shopify sales today',
  description: "Keep the value of today's processed orders visible.",
  connectionNames: ['Shopify'],
  featured: true,
  searchTerms: ['shopify', 'sales', 'revenue', 'orders', 'today'],
  instructions: 'Show one value labeled Sales today.',
  display: 'numbers',
  sources: [{ kind: 'composio', toolkitSlug: 'shopify' }],
  sampleResult: {
    display: 'numbers',
    updatedAt: '2026-01-01T00:00:00.000Z',
    groups: [
      {
        title: 'Today',
        values: [
          {
            label: 'Sales today',
            value: '$2,840',
            actions: ['Show included orders', 'Explain sales total'],
          },
        ],
      },
    ],
  },
}
const RECOMMENDATION_INPUT = {
  runId: RUN_ID,
  connectedConnections: [
    {
      ...BREVO_CONNECTION,
      description: 'Read email campaign performance.',
    },
  ],
  catalogTemplates: [SHOPIFY_SALES_TEMPLATE],
  threadId: null,
  recommendations: [],
  message: 'I keep checking Shopify revenue.',
}

function createFeedItem(overrides = {}) {
  return {
    source: 'Hacker News',
    title: 'A useful agent workflow',
    summary: 'A discussion about practical agent use.',
    url: 'https://news.ycombinator.com/item?id=123',
    publishedAt: '2026-08-17T18:00:00.000Z',
    metrics: [
      { kind: 'score', label: 'Points', value: 312 },
      { kind: 'comments', label: 'Comments', value: 128 },
    ],
    actions: ['Summarize discussion', 'List practical uses'],
    ...overrides,
  }
}

function createFeedResult() {
  return {
    display: 'feed',
    updatedAt: UPDATED_AT,
    items: [createFeedItem()],
  }
}

function createCalendarEvent(overrides = {}) {
  return {
    title: 'Product review',
    startsAt: '2026-09-02T14:30:00-07:00',
    endsAt: '2026-09-02T15:30:00-07:00',
    allDay: false,
    location: 'Studio',
    description: 'Review the latest product direction.',
    url: 'https://calendar.example.com/event/123',
    actions: ['View meeting details', 'Check attendee list'],
    ...overrides,
  }
}

function createCalendarResult() {
  return {
    display: 'calendar',
    updatedAt: UPDATED_AT,
    events: [createCalendarEvent()],
  }
}

test('custom feed parser accepts provider-independent items', () => {
  const result = parseCustomFeedWidgetAssistantResponse(
    JSON.stringify({ items: [createFeedItem()] }),
    UPDATED_AT,
    'feed',
  )

  assert.equal(result.updatedAt, UPDATED_AT)
  assert.equal(result.items[0].source, 'Hacker News')
  assert.equal(result.items[0].metrics[1].value, 128)
  assert.deepEqual(result.items[0].actions, [
    'Summarize discussion',
    'List practical uses',
  ])
})

test('custom widget result bounds visible suggested actions', () => {
  assert.throws(() =>
    parseCustomFeedWidgetAssistantResponse(
      JSON.stringify({
        items: [
          createFeedItem({
            actions: ['First action', 'Second action', 'Third action'],
          }),
        ],
      }),
      UPDATED_AT,
      'feed',
    ),
  )
  assert.throws(
    () =>
      parseCustomFeedWidgetAssistantResponse(
        JSON.stringify({
          items: [
            createFeedItem({ actions: ['Summarize discussion'] }),
          ],
        }),
        UPDATED_AT,
        'feed',
      ),
    /exactly 2.*actions/,
  )
  assert.throws(() =>
    parseCustomFeedWidgetAssistantResponse(
      JSON.stringify({
        items: [
          createFeedItem({
            actions: [
              'Show daily unique visitors now',
              'Show traffic sources',
            ],
          }),
        ],
      }),
      UPDATED_AT,
      'feed',
    ),
  )
  assert.throws(() =>
    parseCustomFeedWidgetAssistantResponse(
      JSON.stringify({
        items: [
          createFeedItem({
            actions: ['Summarize discussion', 'Summarize discussion'],
          }),
        ],
      }),
      UPDATED_AT,
      'feed',
    ),
  )
  assert.throws(() =>
    parseCustomFeedWidgetAssistantResponse(
      JSON.stringify({ items: [{ ...createFeedItem(), actions: undefined }] }),
      UPDATED_AT,
      'feed',
    ),
  )
})

test('custom feed parser accepts the normal Codex result wrapper', () => {
  const result = parseCustomFeedWidgetAssistantResponse(
    `<result_output>${JSON.stringify({ items: [createFeedItem()] })}</result_output>`,
    UPDATED_AT,
    'feed',
  )

  assert.equal(result.items[0].metrics[0].value, 312)
})

test('custom feed parser accepts unavailable metadata and no matches', () => {
  const unavailableResult = parseCustomFeedWidgetAssistantResponse(
    JSON.stringify({
      items: [
        createFeedItem({
          summary: null,
          url: null,
          publishedAt: null,
          metrics: [],
          actions: ['Summarize discussion', 'Find related details'],
        }),
      ],
    }),
    UPDATED_AT,
    'feed',
  )
  const emptyResult = parseCustomFeedWidgetAssistantResponse(
    JSON.stringify({ items: [] }),
    UPDATED_AT,
    'feed',
  )

  assert.equal(unavailableResult.items[0].publishedAt, null)
  assert.deepEqual(unavailableResult.items[0].metrics, [])
  assert.deepEqual(emptyResult.items, [])
})

test('custom feed parser accepts results above the old 15-item limit', () => {
  const items = Array.from({ length: 50 }, (_, index) =>
    createFeedItem({
      title: `Item ${index + 1}`,
      url: `https://example.com/items/${index}`,
    }),
  )

  const result = parseCustomFeedWidgetAssistantResponse(
    JSON.stringify({ items }),
    UPDATED_AT,
    'feed',
  )

  assert.equal(result.items.length, 50)
})

test('custom calendar parser preserves event times and optional details', () => {
  const result = parseCustomFeedWidgetAssistantResponse(
    JSON.stringify({
      events: [
        createCalendarEvent(),
        createCalendarEvent({
          title: 'Company holiday',
          startsAt: '2026-09-07',
          endsAt: null,
          allDay: true,
          location: null,
          description: null,
          url: null,
        }),
      ],
    }),
    UPDATED_AT,
    'calendar',
  )

  assert.equal(result.display, 'calendar')
  assert.equal(result.events[0].startsAt, '2026-09-02T14:30:00-07:00')
  assert.equal(result.events[1].allDay, true)
  assert.equal(result.events[1].location, null)
})

test('custom calendar parser rejects oversized and incomplete results', () => {
  assert.throws(() =>
    parseCustomFeedWidgetAssistantResponse(
      JSON.stringify({
        events: Array.from({ length: 21 }, (_, index) =>
          createCalendarEvent({ title: `Event ${index}` }),
        ),
      }),
      UPDATED_AT,
      'calendar',
    ),
  )
  assert.throws(() =>
    parseCustomFeedWidgetAssistantResponse(
      JSON.stringify({
        events: [createCalendarEvent({ startsAt: 'tomorrow afternoon' })],
      }),
      UPDATED_AT,
      'calendar',
    ),
  )
})

test('custom feed refresh accepts any selected connection and requires one', () => {
  assert.equal(
    CustomFeedWidgetRefreshInputSchema.safeParse({
      runId: RUN_ID,
      instructions: 'Find useful Hacker News discussions.',
      connections: [
        {
          id: '__builtin_web_search',
          name: 'Google Search',
          mcpServerName: null,
        },
      ],
      display: 'feed',
    }).success,
    true,
  )
  assert.equal(
    CustomFeedWidgetRefreshInputSchema.safeParse({
      runId: RUN_ID,
      instructions: 'Show my upcoming meetings.',
      connections: [BREVO_CONNECTION],
      display: 'calendar',
    }).success,
    true,
  )
  assert.equal(
    CustomFeedWidgetRefreshInputSchema.safeParse({
      runId: RUN_ID,
      instructions: 'Show campaign totals.',
      connections: [BREVO_CONNECTION],
      display: 'numbers',
    }).success,
    true,
  )
  assert.equal(
    CustomFeedWidgetRefreshInputSchema.safeParse({
      runId: RUN_ID,
      instructions: 'Compare campaign performance.',
      connections: [BREVO_CONNECTION],
      display: 'metrics',
    }).success,
    true,
  )
  assert.equal(
    CustomFeedWidgetRefreshInputSchema.safeParse({
      runId: RUN_ID,
      instructions: 'Find useful discussions.',
      connections: [],
      display: 'feed',
    }).success,
    false,
  )
  assert.equal(
    CustomFeedWidgetRefreshInputSchema.safeParse({
      runId: RUN_ID,
      instructions: 'Find useful discussions.',
      connections: [BREVO_CONNECTION],
    }).success,
    false,
  )
})

test('custom widget builder exposes renderer-owned dynamic tools', () => {
  const instructions = buildCustomWidgetBuilderDeveloperInstructions(
    'Base instructions.',
  )
  const tools = buildCustomWidgetBuilderDynamicTools()

  assert.match(instructions, /visible widget draft is the only source of truth/i)
  assert.match(instructions, /replace_active_widget/)
  assert.match(instructions, /opening\s+turn a confirmation step before doing any work/i)
  assert.match(instructions, /Do not call any\s+tools, inspect or change the draft/i)
  assert.match(instructions, /start of every other normal user turn/i)
  assert.match(instructions, /without\s+asking the user to select it again/i)
  assert.match(instructions, /Starting setup alone does not mean it is connected/i)
  assert.deepEqual(
    tools.map((tool) => tool.name),
    [
      'offer_widget_connection',
      'get_active_widget',
      'replace_active_widget',
      'run_active_widget_preview',
      'view_active_widget',
    ],
  )
  const replaceTool = tools.find((tool) => tool.name === 'replace_active_widget')
  assert.deepEqual(replaceTool.inputSchema.required, ['widget'])
  assert.deepEqual(replaceTool.inputSchema.properties.widget.required, [
    'name',
    'instructions',
    'connectionIds',
    'display',
    'layout',
  ])
})

test('custom widget execution submits typed data through its dynamic tool', () => {
  const [tool] = buildCustomWidgetExecutionDynamicTools('metrics')
  assert.equal(tool.name, 'submit_widget_result')
  assert.deepEqual(tool.inputSchema.required, ['result'])

  const parsed = parseCustomFeedWidgetSubmittedResult(
    {
      groups: [
        {
          title: 'Campaign',
          columns: 2,
          metrics: [
            {
              label: 'Opens',
              value: '42',
              detail: null,
              actions: ['View openers', 'Explain open rate'],
            },
          ],
        },
      ],
    },
    UPDATED_AT,
    'metrics',
  )
  assert.equal(parsed.display, 'metrics')
})

test('custom widget recommendations accept connected sources and native discovery', () => {
  assert.equal(
    CustomWidgetRecommendationInputSchema.safeParse(RECOMMENDATION_INPUT)
      .success,
    true,
  )

  const prompt = buildCustomWidgetRecommendationContext(RECOMMENDATION_INPUT) + buildCustomWidgetRecommendationDeveloperInstructions('Base instructions.')
  assert.match(prompt, /The reviewed Marble widget templates are/)
  assert.match(prompt, /"id":"shopify-sales-today"/)
  assert.match(prompt, /Prefer showing useful examples over asking a question/)
  assert.match(prompt, /recommend 3 or 4 meaningfully\s+different widgets/)
  assert.match(prompt, /closest match first/)
  assert.match(prompt, /include at least one adjacent idea that uses it/)
  assert.match(prompt, /append_widget_recommendation as soon as the closest match is ready/)
  assert.match(prompt, /Wait for\s+that call to be accepted/)
  assert.match(prompt, /Wait for each append call to be accepted/)
  assert.match(prompt, /additional suggestions.*append_widget_recommendation/s)
  assert.match(prompt, /refines, removes, or reorders.*update_widget_recommendations/s)
  assert.match(prompt, /entirely new set.*update_widget_recommendations.*first new card/s)
  assert.match(prompt, /Ordinary conversation.*neither recommendation tool/s)
  assert.match(prompt, /asks to see\s+templates.*call the appropriate recommendation\s+tool immediately/s)
  assert.match(prompt, /Use a custom recommendation when the user asks/)
  assert.match(prompt, /Reply normally when the user asks a basic question/)
  assert.match(prompt, /"kind":"template","templateId"/)
  assert.match(prompt, /id must not match any supplied template ID/)
  assert.doesNotMatch(prompt, /Treat uncertainty in the user's wording/)
  assert.doesNotMatch(prompt, /A category alone is not a concrete/)
  assert.match(prompt, /"kind":"views","label":"Views","value":184000/)
  assert.match(prompt, /visible example\s+must demonstrate.*main promise/s)
  assert.match(prompt, /Do not return an empty Feed metrics array/)
  assert.match(prompt, /value must be a nonnegative JSON number/)
  assert.match(prompt, /never a string or compact display value/)
  assert.match(prompt, /exact\s+toolkitSlug returned by discovery/)
  assert.match(prompt, /first determine what capabilities the widget\s+needs/)
  assert.match(prompt, /already contains every connection\s+needed to build that widget/)
  assert.match(prompt, /not found on Composio.*recommend it only in your normal chat\s+reply/s)
  assert.match(prompt, /Do not create a card for it/)
  assert.match(prompt, /custom MCP that already appears\s+in connected_connections can be used normally/)
  assert.match(prompt, /retry the\s+complete card list without that source/)
  assert.match(prompt, /"kind":"connection","connectionId"/)
  assert.match(prompt, /example data only/i)
  assert.match(prompt, /COMPOSIO_SEARCH_TOOLS/)
  assert.doesNotMatch(prompt, /popular_integrations/)

  assert.equal(
    CustomWidgetRecommendationInputSchema.safeParse({
      ...RECOMMENDATION_INPUT,
      catalogTemplates: [
        SHOPIFY_SALES_TEMPLATE,
        SHOPIFY_SALES_TEMPLATE,
      ],
    }).success,
    false,
  )
})

test('custom widget recommendations accept complete connected tool descriptions', () => {
  const input = {
    ...RECOMMENDATION_INPUT,
    connectedConnections: [
      {
        ...RECOMMENDATION_INPUT.connectedConnections[0],
        description: 'Capability detail. '.repeat(500),
      },
    ],
  }

  assert.ok(input.connectedConnections[0].description.length > 8_000)
  assert.equal(CustomWidgetRecommendationInputSchema.safeParse(input).success, true)
})

test('custom widget recommendation parser stamps custom samples and validates sources', () => {
  const recommendation = {
    kind: 'custom',
    id: 'shopify-revenue',
    name: 'Revenue today',
    description: "See today's Shopify revenue at a glance.",
    instructions: "Show today's Shopify revenue as one labeled value.",
    display: 'numbers',
    sources: [{ kind: 'composio', toolkitSlug: 'shopify' }],
    sampleResult: {
      display: 'numbers',
      groups: [
        {
          title: null,
          values: [
            { label: 'Revenue today', value: '$2,840', actions: [] },
          ],
        },
      ],
    },
  }
  const result = parseCustomWidgetRecommendationSubmission(
    {
      recommendations: [recommendation],
    },
    RECOMMENDATION_INPUT,
    UPDATED_AT,
  )

  assert.equal(result.recommendations[0].templateId, null)
  assert.equal(result.recommendations[0].sampleResult.updatedAt, UPDATED_AT)

  const connectedResult = parseCustomWidgetRecommendationSubmission(
    {
      recommendations: [
        {
          ...recommendation,
          id: 'campaign-revenue',
          name: 'Campaign revenue',
          sources: [{ kind: 'connection', connectionId: BREVO_CONNECTION.id }],
        },
      ],
    },
    RECOMMENDATION_INPUT,
    UPDATED_AT,
  )
  assert.equal(
    connectedResult.recommendations[0].sources[0].connectionId,
    BREVO_CONNECTION.id,
  )

  assert.throws(() =>
    parseCustomWidgetRecommendationSubmission(
      {
        recommendations: [
          {
            ...recommendation,
            sources: [{ kind: 'composio', toolkitSlug: '../unknown' }],
          },
        ],
      },
      RECOMMENDATION_INPUT,
      UPDATED_AT,
    ),
  )

  assert.throws(
    () =>
      parseCustomWidgetRecommendationSubmission(
        {
          recommendations: [
            { ...recommendation, id: SHOPIFY_SALES_TEMPLATE.id },
          ],
        },
        RECOMMENDATION_INPUT,
        UPDATED_AT,
      ),
    /reused a catalog template ID/,
  )
})

test('custom widget recommendation Feed samples require normalized metrics', () => {
  const recommendation = {
    kind: 'custom',
    id: 'campaign-hook-pulse',
    name: 'Campaign hook pulse',
    description: 'See the hooks used in recent campaign videos.',
    instructions: 'Show recent campaign videos and their engagement counts.',
    display: 'feed',
    sources: [{ kind: 'connection', connectionId: BREVO_CONNECTION.id }],
    sampleResult: {
      display: 'feed',
      items: [
        {
          source: 'Example creator',
          title: 'Example video hook',
          summary: 'An outcome-led opening.',
          url: null,
          publishedAt: null,
          metrics: [
            { kind: 'views', label: 'Views', value: 184000 },
            { kind: 'likes', label: 'Likes', value: 12600 },
            { kind: 'other', label: 'Shares', value: 920 },
          ],
          actions: [],
        },
      ],
    },
  }
  const result = parseCustomWidgetRecommendationSubmission(
    {
      recommendations: [recommendation],
    },
    RECOMMENDATION_INPUT,
    UPDATED_AT,
  )

  assert.equal(result.recommendations[0].sampleResult.updatedAt, UPDATED_AT)
  assert.deepEqual(result.recommendations[0].sampleResult.items[0].metrics, [
    { kind: 'views', label: 'Views', value: 184000 },
    { kind: 'likes', label: 'Likes', value: 12600 },
    { kind: 'other', label: 'Shares', value: 920 },
  ])

  assert.throws(() =>
    parseCustomWidgetRecommendationSubmission(
      {
        recommendations: [
          {
            ...recommendation,
            sampleResult: {
              ...recommendation.sampleResult,
              items: [
                {
                  ...recommendation.sampleResult.items[0],
                  metrics: [{ label: 'Views', value: '184K' }],
                },
              ],
            },
          },
        ],
      },
      RECOMMENDATION_INPUT,
      UPDATED_AT,
    ),
  )
})

test('custom widget recommendation parser accepts Calendar samples', () => {
  const result = parseCustomWidgetRecommendationSubmission(
    {
      recommendations: [
        {
          kind: 'custom',
          id: 'upcoming-schedule',
          name: 'Upcoming schedule',
          description: 'See upcoming meetings with their times.',
          instructions: 'Show the next five calendar events in time order.',
          display: 'calendar',
          sources: [{
            kind: 'connection',
            connectionId: BREVO_CONNECTION.id,
          }],
          sampleResult: {
            display: 'calendar',
            events: [
              createCalendarEvent({ url: null, actions: [] }),
            ],
          },
        },
      ],
    },
    RECOMMENDATION_INPUT,
    UPDATED_AT,
  )

  assert.equal(result.recommendations[0].display, 'calendar')
  assert.equal(
    result.recommendations[0].sampleResult.events[0].startsAt,
    '2026-09-02T14:30:00-07:00',
  )
})

test('custom widget recommendation parser resolves reviewed catalog templates', () => {
  const result = parseCustomWidgetRecommendationSubmission(
    {
      recommendations: [
        { kind: 'template', templateId: SHOPIFY_SALES_TEMPLATE.id },
      ],
    },
    RECOMMENDATION_INPUT,
    UPDATED_AT,
  )

  assert.deepEqual(result.recommendations[0], {
    id: SHOPIFY_SALES_TEMPLATE.id,
    templateId: SHOPIFY_SALES_TEMPLATE.id,
    name: SHOPIFY_SALES_TEMPLATE.name,
    description: SHOPIFY_SALES_TEMPLATE.description,
    instructions: SHOPIFY_SALES_TEMPLATE.instructions,
    display: SHOPIFY_SALES_TEMPLATE.display,
    sources: SHOPIFY_SALES_TEMPLATE.sources,
    sampleResult: {
      ...SHOPIFY_SALES_TEMPLATE.sampleResult,
      updatedAt: UPDATED_AT,
    },
  })

  assert.throws(
    () =>
      parseCustomWidgetRecommendationSubmission(
        {
          recommendations: [
            { kind: 'template', templateId: 'unknown-template' },
          ],
        },
        RECOMMENDATION_INPUT,
        UPDATED_AT,
      ),
    /unknown widget template/,
  )
})

test('custom feed prompt keeps the instructions provider-independent', () => {
  const prompt = buildCustomFeedWidgetRefreshPrompt(
    'Find LinkedIn posts about practical AI workflows. Keep the 50 strongest results.',
    'feed',
    [BREVO_CONNECTION],
  )

  assert.match(prompt, /explicit requested result count as the target/)
  assert.match(prompt, /search, list, or batch/)
  assert.match(prompt, /If a connection tool call fails, correct the request/)
  assert.doesNotMatch(prompt, /no more than 4 connection tool calls/i)
  assert.match(prompt, /selected connections/)
  assert.match(prompt, /"mcpServerName":"BrevoMCP"/)
  assert.match(prompt, /Inspect that server's available tools/)
  assert.match(prompt, /Do not set optional filter/)
  assert.match(prompt, /do not change which records are returned/)
  assert.match(prompt, /Suggested actions must be read-only/)
  assert.match(prompt, /exactly 2 for every item, value, or event/)
  assert.match(prompt, /2 through 4 words per label/)
  assert.match(prompt, /Do not merely restate/)
  assert.match(prompt, /submitted verbatim/)
  assert.match(prompt, /tools currently exposed for the selected\s+connections/)
  assert.match(prompt, /"actions"/)
  assert.doesNotMatch(prompt, /Use the Reddit connection directly/)
  assert.doesNotMatch(prompt, /excludePdfAttachment/)
  assert.doesNotMatch(prompt, /up to 15/)
})

test('custom calendar prompt requests normalized event fields', () => {
  const prompt = buildCustomFeedWidgetRefreshPrompt(
    'Show my upcoming meetings.',
    'calendar',
    [BREVO_CONNECTION],
  )

  assert.match(prompt, /upcoming calendar events in chronological order/)
  assert.match(prompt, /"startsAt"/)
  assert.match(prompt, /"endsAt"/)
  assert.match(prompt, /"allDay"/)
  assert.match(prompt, /calendar account email or provider name/)
  assert.doesNotMatch(prompt, /"source":"Source name"/)
})

test('custom feed parser rejects Markdown and unsafe URLs', () => {
  assert.throws(
    () =>
      parseCustomFeedWidgetAssistantResponse(
        '```json\n{"items":[]}\n```',
        UPDATED_AT,
        'feed',
      ),
    /invalid custom widget JSON/,
  )

  assert.throws(() =>
    parseCustomFeedWidgetAssistantResponse(
      JSON.stringify({ items: [createFeedItem({ url: 'file:///tmp/item' })] }),
      UPDATED_AT,
      'feed',
    ),
  )
})

test('custom numbers parser accepts grouped display-ready values', () => {
  const result = parseCustomFeedWidgetAssistantResponse(
    JSON.stringify({
      groups: [
        {
          title: 'Marble Waitlist',
          values: [
            {
              label: 'Sent',
              value: '110',
              actions: ['View recipients', 'Check delivery gaps'],
            },
            {
              label: 'Opened',
              value: '23',
              actions: ['View openers', 'Explain open rate'],
            },
          ],
        },
        {
          title: 'Product Update',
          values: [
            {
              label: 'Click rate',
              value: '16.7%',
              actions: ['View clicked links', 'Explain click rate'],
            },
          ],
        },
      ],
    }),
    UPDATED_AT,
    'numbers',
  )

  assert.equal(result.display, 'numbers')
  assert.equal(result.groups[0].values[1].label, 'Opened')
  assert.equal(result.groups[1].values[0].value, '16.7%')
})

test('custom numbers prompt requests labels without mandatory comparisons', () => {
  const prompt = buildCustomFeedWidgetRefreshPrompt(
    'Show the number of waitlist campaign opens and clicks.',
    'numbers',
    [BREVO_CONNECTION],
  )

  assert.match(prompt, /display-ready/)
  assert.match(prompt, /Do not\s+add percentage changes/)
  assert.match(prompt, /"groups"/)
  assert.doesNotMatch(prompt, /"items"/)
})

test('custom numbers parser rejects unlabeled and oversized results', () => {
  assert.throws(() =>
    parseCustomFeedWidgetAssistantResponse(
      JSON.stringify({
        groups: [
          {
            title: null,
            values: [
              {
                label: '',
                value: '23',
                actions: ['View openers', 'Explain open rate'],
              },
            ],
          },
        ],
      }),
      UPDATED_AT,
      'numbers',
    ),
  )

  assert.throws(() =>
    parseCustomFeedWidgetAssistantResponse(
      JSON.stringify({
        groups: Array.from({ length: 11 }, (_, index) => ({
          title: `Group ${index}`,
          values: [
            {
              label: 'Views',
              value: '23',
              actions: ['Show daily breakdown', 'Show traffic sources'],
            },
          ],
        })),
      }),
      UPDATED_AT,
      'numbers',
    ),
  )
})

test('custom metrics parser accepts grouped measurements and related rates', () => {
  const result = parseCustomFeedWidgetAssistantResponse(
    JSON.stringify({
      groups: [
        {
          title: 'Waitlist - Public Beta Launch',
          columns: 4,
          metrics: [
            {
              label: 'Recipients',
              value: '124',
              detail: '100%',
              actions: ['View recipients', 'Check delivery gaps'],
            },
            {
              label: 'Opens',
              value: '35',
              detail: '31.82%',
              actions: ['View openers', 'Explain open rate'],
            },
            {
              label: 'Clicks',
              value: '7',
              detail: '6.36%',
              actions: ['View clicked links', 'Find top clickers'],
            },
            {
              label: 'Unsubscribes',
              value: '0',
              detail: '0%',
              actions: ['View unsubscribers', 'Check unsubscribe timing'],
            },
          ],
        },
        {
          title: 'Regular Users - Product Update',
          columns: 3,
          metrics: [
            {
              label: 'Recipients',
              value: '62',
              detail: null,
              actions: ['View recipients', 'Check delivery gaps'],
            },
            {
              label: 'Opens',
              value: '15',
              detail: '25%',
              actions: ['View openers', 'Explain open rate'],
            },
            {
              label: 'Clicks',
              value: '1',
              detail: '1.67%',
              actions: ['View clicked links', 'Find top clickers'],
            },
          ],
        },
      ],
    }),
    UPDATED_AT,
    'metrics',
  )

  assert.equal(result.display, 'metrics')
  assert.equal(result.groups[0].columns, 4)
  assert.equal(result.groups[0].metrics[1].detail, '31.82%')
  assert.equal(result.groups[1].metrics[0].detail, null)
})

test('custom metrics prompt limits groups to requested key measurements', () => {
  const prompt = buildCustomFeedWidgetRefreshPrompt(
    'Compare the key results for my two Brevo campaigns.',
    'metrics',
    [BREVO_CONNECTION],
  )

  assert.match(prompt, /compact groups of related measurements/)
  assert.match(prompt, /Prefer 3 or 4/)
  assert.match(prompt, /Do not add secondary operational measurements/)
  assert.match(prompt, /"columns":4/)
})

test('custom metrics parser rejects unsupported columns and oversized groups', () => {
  assert.throws(() =>
    parseCustomFeedWidgetAssistantResponse(
      JSON.stringify({
        groups: [
          {
            title: 'Campaign',
            columns: 5,
            metrics: [
              {
                label: 'Opens',
                value: '35',
                detail: '31.82%',
                actions: ['View openers', 'Explain open rate'],
              },
            ],
          },
        ],
      }),
      UPDATED_AT,
      'metrics',
    ),
  )

  assert.throws(() =>
    parseCustomFeedWidgetAssistantResponse(
      JSON.stringify({
        groups: [
          {
            title: 'Campaign',
            columns: 3,
            metrics: Array.from({ length: 7 }, (_, index) => ({
              label: `Metric ${index}`,
              value: String(index),
              detail: null,
              actions: ['View openers', 'Explain open rate'],
            })),
          },
        ],
      }),
      UPDATED_AT,
      'metrics',
    ),
  )
})

test('custom widget question input accepts whole-widget and multiple matching contexts', () => {
  const baseInput = {
    widgetName: 'Agent discussions',
    instructions: 'Find useful agent discussions.',
    connections: [BREVO_CONNECTION],
    result: {
      ...createFeedResult(),
      items: [
        createFeedItem(),
        createFeedItem({
          title: 'A second useful workflow',
          url: 'https://news.ycombinator.com/item?id=456',
        }),
      ],
    },
    history: [],
    question: 'What is the most important idea here?',
  }

  assert.equal(
    CustomWidgetQuestionInputSchema.safeParse({
      ...baseInput,
      selections: [],
    }).success,
    true,
  )
  assert.equal(
    CustomWidgetQuestionInputSchema.safeParse({
      ...baseInput,
      selections: [
        { kind: 'feed-item', itemIndex: 0 },
        { kind: 'feed-item', itemIndex: 1 },
      ],
    }).success,
    true,
  )
  assert.equal(
    CustomWidgetQuestionInputSchema.safeParse({
      ...baseInput,
      selections: [
        { kind: 'feed-item', itemIndex: 0 },
        { kind: 'feed-item', itemIndex: 0 },
      ],
    }).success,
    false,
  )
})

test('custom widget question input rejects selections outside the visible result', () => {
  const baseInput = {
    widgetName: 'Agent discussions',
    instructions: 'Find useful agent discussions.',
    connections: [BREVO_CONNECTION],
    result: createFeedResult(),
    history: [],
    question: 'Explain this.',
  }

  assert.equal(
    CustomWidgetQuestionInputSchema.safeParse({
      ...baseInput,
      selections: [{ kind: 'feed-item', itemIndex: 1 }],
    }).success,
    false,
  )
  assert.equal(
    CustomWidgetQuestionInputSchema.safeParse({
      ...baseInput,
      selections: [
        {
          kind: 'metric-value',
          groupIndex: 0,
          metricIndex: 0,
        },
      ],
    }).success,
    false,
  )
})

test('custom widget question input accepts visible Calendar events', () => {
  const baseInput = {
    widgetName: 'Upcoming schedule',
    instructions: 'Show upcoming meetings.',
    connections: [BREVO_CONNECTION],
    result: createCalendarResult(),
    history: [],
    question: 'Who is attending this event?',
  }

  assert.equal(
    CustomWidgetQuestionInputSchema.safeParse({
      ...baseInput,
      selections: [{ kind: 'calendar-event', eventIndex: 0 }],
    }).success,
    true,
  )
  assert.equal(
    CustomWidgetQuestionInputSchema.safeParse({
      ...baseInput,
      selections: [{ kind: 'calendar-event', eventIndex: 1 }],
    }).success,
    false,
  )
})

test('custom widget question input accepts Feed selections beyond index 14', () => {
  const items = Array.from({ length: 50 }, (_, index) =>
    createFeedItem({
      title: `Item ${index + 1}`,
      url: `https://example.com/items/${index}`,
    }),
  )

  assert.equal(
    CustomWidgetQuestionInputSchema.safeParse({
      widgetName: 'Agent discussions',
      instructions: 'Find useful agent discussions.',
      connections: [BREVO_CONNECTION],
      result: {
        display: 'feed',
        updatedAt: UPDATED_AT,
        items,
      },
      selections: [{ kind: 'feed-item', itemIndex: 49 }],
      history: [],
      question: 'Explain this.',
    }).success,
    true,
  )
})

test('custom widget question input accepts at most all 80 Numbers values', () => {
  const groups = Array.from({ length: 10 }, (_, groupIndex) => ({
    title: `Group ${groupIndex}`,
    values: Array.from({ length: 8 }, (_, valueIndex) => ({
      label: `Value ${valueIndex}`,
      value: String(groupIndex * 8 + valueIndex),
      actions: [],
    })),
  }))
  const selections = groups.flatMap((group, groupIndex) =>
    group.values.map((_, valueIndex) => ({
      kind: 'numbers-value',
      groupIndex,
      valueIndex,
    })),
  )
  const input = {
    widgetName: 'All values',
    instructions: 'Show every value.',
    connections: [BREVO_CONNECTION],
    result: {
      display: 'numbers',
      updatedAt: UPDATED_AT,
      groups,
    },
    history: [],
    question: 'Compare these values.',
  }

  assert.equal(
    CustomWidgetQuestionInputSchema.safeParse({
      ...input,
      selections,
    }).success,
    true,
  )
  assert.equal(
    CustomWidgetQuestionInputSchema.safeParse({
      ...input,
      selections: [...selections, selections[0]],
    }).success,
    false,
  )
})

test('custom widget question input bounds temporary follow-up history', () => {
  const input = {
    widgetName: 'Agent discussions',
    instructions: 'Find useful agent discussions.',
    connections: [BREVO_CONNECTION],
    result: createFeedResult(),
    selections: [],
    question: 'What changed?',
  }

  assert.equal(
    CustomWidgetQuestionInputSchema.safeParse({
      ...input,
      history: Array.from({ length: 6 }, (_, index) => ({
        question: `Question ${index}`,
        answer: `Answer ${index}`,
      })),
    }).success,
    true,
  )
  assert.equal(
    CustomWidgetQuestionInputSchema.safeParse({
      ...input,
      history: Array.from({ length: 7 }, (_, index) => ({
        question: `Question ${index}`,
        answer: `Answer ${index}`,
      })),
    }).success,
    false,
  )
})

test('custom widget question prompt resolves multiple selected structured values', () => {
  const prompt = buildCustomWidgetQuestionPrompt({
    widgetName: 'Agent discussions',
    instructions: 'Find useful agent discussions.',
    connections: [BREVO_CONNECTION],
    result: {
      ...createFeedResult(),
      items: [
        createFeedItem(),
        createFeedItem({
          title: 'A second useful workflow',
          url: 'https://news.ycombinator.com/item?id=456',
        }),
      ],
    },
    selections: [
      { kind: 'feed-item', itemIndex: 0 },
      { kind: 'feed-item', itemIndex: 1 },
    ],
    history: [
      {
        question: 'Summarize this item.',
        answer: 'It describes a useful agent workflow.',
      },
    ],
    question: 'Why is this relevant?',
  })

  assert.match(prompt, /current visible state/)
  assert.match(prompt, /A useful agent workflow/)
  assert.match(prompt, /A second useful workflow/)
  assert.match(prompt, /Why is this relevant\?/)
  assert.match(prompt, /It describes a useful agent workflow/)
  assert.match(prompt, /understand follow-up references/)
  assert.match(prompt, /exact widget result above as the primary subject/)
  assert.match(prompt, /selected\s+contexts array is non-empty/)
  assert.match(prompt, /cannot change the\s+widget itself/)
  assert.match(prompt, /click the "Edit widget" button/)
  assert.match(prompt, /Do not claim that the widget was changed/)
  assert.match(prompt, /Handle this as a normal Codex task/)
  assert.match(prompt, /as many tool calls as the\s+request requires/)
  assert.match(prompt, /Never infer an identity, email address, number/)
  assert.doesNotMatch(prompt, /at most 2 read-only connection calls/)
  assert.doesNotMatch(prompt, /innerHTML|DOM element/)
})

test('custom widget question parser accepts strict answer JSON', () => {
  const result = parseCustomWidgetQuestionAssistantResponse(
    '<result_output>{"answer":"The first campaign has the stronger open rate."}</result_output>',
  )

  assert.equal(
    result.answer,
    'The first campaign has the stronger open rate.',
  )
  assert.throws(
    () =>
      parseCustomWidgetQuestionAssistantResponse(
        '```json\n{"answer":"Not accepted"}\n```',
      ),
    /invalid widget question JSON/,
  )
})

test('custom feed reads completed assistant text from app-server events', () => {
  const message = getCustomFeedWidgetAssistantText({
    type: 'agent.output',
    parsed: {
      method: 'item/completed',
      params: {
        item: {
          type: 'agentMessage',
          text: '<result_output>Azure requires sign-in.</result_output>',
        },
      },
    },
  })

  assert.equal(message, 'Azure requires sign-in.')
})

test('custom widget recognizes completed calls to the selected connection', () => {
  const selectedCall = {
    type: 'agent.output',
    parsed: {
      method: 'item/completed',
      params: {
        item: {
          type: 'mcpToolCall',
          server: 'BrevoMCP',
          tool: 'email_campaign_management_get_email_campaigns',
          error: null,
        },
      },
    },
  }
  const otherCall = {
    type: 'agent.output',
    parsed: {
      method: 'item/completed',
      params: {
        item: {
          type: 'mcpToolCall',
          server: 'airtable',
          tool: 'list_records',
          error: null,
        },
      },
    },
  }

  assert.equal(
    didCustomFeedWidgetUseSelectedConnection(selectedCall, [BREVO_CONNECTION]),
    true,
  )
  assert.equal(
    didCustomFeedWidgetUseSelectedConnection(otherCall, [BREVO_CONNECTION]),
    false,
  )
})

test('custom widget recognizes native web search when it is selected', () => {
  const webSearchCall = {
    type: 'agent.output',
    parsed: {
      method: 'item/completed',
      params: { item: { type: 'webSearch', error: null } },
    },
  }
  const webSearchConnection = {
    id: '__builtin_web_search',
    name: 'Google Search',
    mcpServerName: null,
  }

  assert.equal(
    didCustomFeedWidgetUseSelectedConnection(webSearchCall, [webSearchConnection]),
    true,
  )
  assert.equal(
    didCustomFeedWidgetUseSelectedConnection(webSearchCall, [BREVO_CONNECTION]),
    false,
  )
})

test('custom widget reports failed selected connection calls', () => {
  const failedCall = {
    type: 'agent.output',
    parsed: {
      method: 'item/completed',
      params: {
        item: {
          type: 'mcpToolCall',
          server: 'BrevoMCP',
          tool: 'list_campaigns',
          status: 'failed',
          error: { message: 'Timed out.' },
        },
      },
    },
  }

  assert.equal(
    getCustomFeedWidgetSelectedConnectionToolOutcome(failedCall, [
      BREVO_CONNECTION,
    ]),
    'failure',
  )
  assert.equal(
    didCustomFeedWidgetUseSelectedConnection(failedCall, [BREVO_CONNECTION]),
    false,
  )
})

test('recommendation tools expose strict singleton append and complete replacement arguments', () => {
  const [appendTool, updateTool] = buildCustomWidgetRecommendationDynamicTools()
  assert.equal(appendTool.name, 'append_widget_recommendation')
  assert.deepEqual(appendTool.inputSchema.required, ['recommendation'])
  assert.equal(appendTool.inputSchema.additionalProperties, false)
  assert.equal(updateTool.name, 'update_widget_recommendations')
  assert.deepEqual(updateTool.inputSchema.required, ['recommendations'])
  assert.equal(updateTool.inputSchema.additionalProperties, false)
  assert.deepEqual(parseCustomWidgetRecommendationSubmission({ recommendations: [] }, RECOMMENDATION_INPUT, UPDATED_AT), { recommendations: [] })
  const item = { kind: 'template', templateId: SHOPIFY_SALES_TEMPLATE.id }
  const appended = parseCustomWidgetRecommendationAppendSubmission(
    { recommendation: item },
    RECOMMENDATION_INPUT,
    UPDATED_AT,
  )
  assert.equal(appended.id, SHOPIFY_SALES_TEMPLATE.id)
  assert.throws(() => parseCustomWidgetRecommendationAppendSubmission(
    { recommendation: [item] },
    RECOMMENDATION_INPUT,
    UPDATED_AT,
  ))
  assert.throws(() => parseCustomWidgetRecommendationAppendSubmission(
    { recommendation: item, recommendations: [] },
    RECOMMENDATION_INPUT,
    UPDATED_AT,
  ))
  assert.throws(() => parseCustomWidgetRecommendationAppendSubmission(
    { recommendation: { ...item, extra: true } },
    RECOMMENDATION_INPUT,
    UPDATED_AT,
  ))
  assert.throws(() => parseCustomWidgetRecommendationSubmission({ recommendations: [item, item] }, RECOMMENDATION_INPUT, UPDATED_AT), /unique/)
  assert.throws(() => parseCustomWidgetRecommendationSubmission({ recommendations: Array(5).fill(item) }, RECOMMENDATION_INPUT, UPDATED_AT))
})

test('recommendation reducer appends once and rejects duplicate or fifth cards', () => {
  const first = parseCustomWidgetRecommendationAppendSubmission(
    { recommendation: { kind: 'template', templateId: SHOPIFY_SALES_TEMPLATE.id } },
    RECOMMENDATION_INPUT,
    UPDATED_AT,
  )
  const appended = recommendationReducer(INITIAL_RECOMMENDATION_STATE, {
type: 'append', requestId: 'request-1', recommendation: first,
  })
  assert.deepEqual(appended.recommendations, [first])

  const duplicate = recommendationReducer(appended, {
type: 'append', requestId: 'request-2', recommendation: first,
  })
  assert.strictEqual(duplicate.recommendations, appended.recommendations)
  assert.equal(duplicate.completedMutation.success, false)
  assert.match(duplicate.completedMutation.contentItems[0].text, /already visible.*update_widget_recommendations/)

  const fourCards = Array.from({ length: 4 }, (_, index) => ({
    ...first,
    id: `card-${index + 1}`,
  }))
  const replaced = recommendationReducer(duplicate, {
type: 'replace', requestId: 'request-3', recommendations: fourCards,
  })
  assert.strictEqual(replaced.recommendations, fourCards)

  const fifth = recommendationReducer(replaced, {
type: 'append', requestId: 'request-4',
    recommendation: { ...first, id: 'card-5' },
  })
  assert.strictEqual(fifth.recommendations, fourCards)
  assert.equal(fifth.completedMutation.success, false)
  assert.match(fifth.completedMutation.contentItems[0].text, /Four recommendation cards.*update_widget_recommendations/)
  assert.strictEqual(
    recommendationReducer(fifth, { type: 'reset' }),
    INITIAL_RECOMMENDATION_STATE,
  )
})

test('recommendations preserve every source and reject any invalid requirement', () => {
  const sources = [
    { kind: 'connection', connectionId: BREVO_CONNECTION.id },
    { kind: 'composio', toolkitSlug: 'shopify' },
  ]
  const custom = {
    kind: 'custom', id: 'campaign-and-sales', name: 'Campaign and sales',
    description: 'Compare campaign activity with sales.',
    instructions: 'Compare campaign activity with sales.',
    display: 'numbers', sources,
    sampleResult: { display: 'numbers', groups: SHOPIFY_SALES_TEMPLATE.sampleResult.groups },
  }
  const submit = (requirements) => parseCustomWidgetRecommendationSubmission(
    { recommendations: [{ ...custom, sources: requirements }] }, RECOMMENDATION_INPUT, UPDATED_AT,
  )
  assert.deepEqual(submit(sources).recommendations[0].sources, sources)
  assert.throws(() => submit([]), /Too small/)
  assert.throws(() => submit([sources[0], sources[0]]), /unique/)
  assert.throws(() => submit([sources[0], { kind: 'composio', toolkitSlug: '../unknown' }]), /Invalid/)
  assert.throws(() => submit([sources[1], { kind: 'connection', connectionId: 'disconnected' }]), /not currently connected/)

  const template = { ...SHOPIFY_SALES_TEMPLATE, connectionNames: ['Brevo', 'Shopify'], sources }
  const result = parseCustomWidgetRecommendationSubmission(
    { recommendations: [{ kind: 'template', templateId: template.id }] },
    { ...RECOMMENDATION_INPUT, catalogTemplates: [template] }, UPDATED_AT,
  )
  assert.deepEqual(result.recommendations[0].sources, sources)
})

test('catalog templates keep their sources without looking up Composio credentials', async () => {
  const card = parseCustomWidgetRecommendationAppendSubmission(
    { recommendation: { kind: 'template', templateId: SHOPIFY_SALES_TEMPLATE.id } },
    RECOMMENDATION_INPUT,
    UPDATED_AT,
  )
  const resolved = await resolveCustomWidgetRecommendationIntegration(card, () => {
    assert.fail('A catalog recommendation must work without a Composio key')
  })
  assert.deepEqual(resolved.sources, SHOPIFY_SALES_TEMPLATE.sources)
  assert.deepEqual(resolved.integrations, [])
  assert.equal(resolved.templateId, SHOPIFY_SALES_TEMPLATE.id)
})

test('discovered apps outside the template catalog resolve to live metadata', async () => {
  const input = { ...RECOMMENDATION_INPUT, catalogTemplates: [], connectedConnections: [] }
  const custom = {
    kind: 'custom', id: 'new-source', name: 'Invoices', description: 'Outstanding invoices',
    instructions: 'List outstanding invoices.', display: 'feed',
    sources: [{ kind: 'composio', toolkitSlug: 'new_invoice_app' }],
    sampleResult: { display: 'feed', items: [] },
  }
  const update = parseCustomWidgetRecommendationSubmission({ recommendations: [custom] }, input, UPDATED_AT)
  const detail = {
    toolkitSlug: 'new_invoice_app', name: 'New Invoice App', description: 'Read invoices.',
    logoUrl: 'https://example.com/logo.png', auth: { type: 'credentials', scheme: 'API_KEY' },
  }
  const calls = []
  const resolved = await resolveCustomWidgetRecommendationIntegrations(update, async (slug) => {
    calls.push(slug)
    return detail
  })
  assert.deepEqual(calls, ['new_invoice_app'])
  assert.deepEqual(resolved.recommendations[0].integrations, [detail])
  assert.deepEqual(
    await resolveCustomWidgetRecommendationIntegration(update.recommendations[0], async () => detail),
    resolved.recommendations[0],
  )
  assert.equal(CustomWidgetRecommendationInputSchema.safeParse({ ...input, recommendations: resolved.recommendations }).success, true)
  await assert.rejects(resolveCustomWidgetRecommendationIntegrations(update, async () => ({ ...detail, toolkitSlug: 'wrong_app' })), /wrong app/)
  await assert.rejects(resolveCustomWidgetRecommendationIntegrations(update, async () => { throw new Error('Unsupported authentication') }), /Unsupported authentication/)
})


test('discovery resolves every app once across multi-connection cards', async () => {
  const sources = [
    { kind: 'composio', toolkitSlug: 'new_invoice_app' },
    { kind: 'composio', toolkitSlug: 'new_payments_app' },
    { kind: 'connection', connectionId: BREVO_CONNECTION.id },
  ]
  const recommendations = ['invoices', 'payments'].map((id) => ({ id, sources }))
  const calls = []
  const result = await resolveCustomWidgetRecommendationIntegrations({ recommendations }, async (toolkitSlug) => {
    calls.push(toolkitSlug)
    return { toolkitSlug, name: toolkitSlug, description: 'Discovered app',
      logoUrl: 'https://example.com/logo.png', auth: { type: 'managed' } }
  })
  assert.deepEqual(calls, ['new_invoice_app', 'new_payments_app'])
  for (const card of result.recommendations) {
    assert.deepEqual(card.sources, sources)
    assert.deepEqual(card.integrations.map((integration) => integration.toolkitSlug), calls)
  }
})


for (const outcomes of [['success', 'failure'], ['failure', 'success'], ['failure'], []]) {
  test(`widget submission after ${outcomes.join(', ') || 'no connection calls'}`, async () => {
    const source = readFileSync(new URL('../../electron/main.mjs', import.meta.url), 'utf8')
    const start = source.indexOf('async function refreshTalkCustomFeedWidget(')
    const end = source.indexOf('\n}\n', start)
    let response
    const context = vm.createContext({
      buildCustomFeedWidgetRefreshPrompt,
      buildCustomWidgetExecutionDynamicTools,
      getCustomFeedWidgetSelectedConnectionToolOutcome,
      parseCustomFeedWidgetSubmittedResult,
      runTalkCustomWidgetCodex: async (options) => {
        for (const outcome of outcomes) {
          options.onEvent({ type: 'agent.output', parsed: {
            method: 'item/completed', params: { item: {
              type: 'mcpToolCall', server: 'BrevoMCP', tool: 'list_campaigns',
              status: outcome === 'failure' ? 'failed' : 'completed',
              error: outcome === 'failure' ? { message: 'Timed out.' } : null,
            } },
          } })
        }
        response = options.onDynamicToolCall({
          tool: 'submit_widget_result', arguments: { result: { items: [createFeedItem()] } },
        })
        return { assistantText: 'Finished.' }
      },
    })
    vm.runInContext(source.slice(start, end + 2), context)
    const result = await context.refreshTalkCustomFeedWidget({
      instructions: 'Show campaigns.', display: 'feed', connections: [BREVO_CONNECTION],
    }, null)
    const shouldAccept = outcomes.includes('success')
    assert.equal(response.success, shouldAccept)
    assert.equal(result.result !== null, shouldAccept)
  })
}
