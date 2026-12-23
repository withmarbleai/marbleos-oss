import { ComposioIntegrationDetailSchema, ComposioToolkitSlugSchema } from '../shared/composio-integration.js'
import { z } from 'zod'
import {
  createCustomWidgetRefreshState,
  DEFAULT_CUSTOM_WIDGET_REFRESH_INTERVAL_MINUTES,
  isCustomWidgetRefreshInterval,
} from '../shared/custom-widget-refresh.js'

import { hasCurrentCustomWidgetSuggestedActions } from '../shared/custom-widget-actions.js'
import { stripResultOutputMarkup } from '../shared/result-output.js'
import { CustomMetricGroupSchema, CustomMetricsPayloadSchema, CUSTOM_METRIC_FORMAT_SCHEMAS, getCustomWidgetMetricGroups } from '../shared/custom-widget-metrics.js'
import { getCustomWidgetSelectionKey, isCustomWidgetSelectionPresent } from '../shared/custom-widget-selection.js'
export { getCustomWidgetSelectionKey, isCustomWidgetSelectionPresent } from '../shared/custom-widget-selection.js'

const CustomWidgetSuggestedActionsSchema = z
  .array(z.string().trim())
  .refine(hasCurrentCustomWidgetSuggestedActions, {
    message:
      'Suggested widget actions must be empty or contain exactly 2 unique actions of 2 through 4 words.',
  })

const CustomFeedMetricSchema = z
  .object({
    kind: z.enum(['score', 'comments', 'likes', 'replies', 'views', 'other']),
    label: z.string().trim().min(1).max(40),
    value: z.number().nonnegative(),
  })
  .strict()

const CustomFeedItemSchema = z
  .object({
    source: z.string().trim().min(1),
    title: z.string().trim().min(1),
    summary: z.string().trim().min(1).nullable(),
    url: z
      .url()
      .refine((value) => ['http:', 'https:'].includes(new URL(value).protocol), {
        message: 'Custom feed item URLs must use HTTP or HTTPS.',
      })
      .nullable(),
    publishedAt: z.iso.datetime().nullable(),
    metrics: z.array(CustomFeedMetricSchema).max(4),
    actions: CustomWidgetSuggestedActionsSchema,
  })
  .strict()

const CustomFeedPayloadSchema = z
  .object({
    items: z.array(CustomFeedItemSchema),
  })
  .strict()

const CustomNumbersValueSchema = z
  .object({
    label: z.string().trim().min(1).max(80),
    value: z.string().trim().min(1).max(80),
    actions: CustomWidgetSuggestedActionsSchema,
  })
  .strict()

const CustomNumbersGroupSchema = z
  .object({
    title: z.string().trim().min(1).max(160).nullable(),
    values: z.array(CustomNumbersValueSchema).min(1).max(8),
  })
  .strict()

const CustomNumbersPayloadSchema = z
  .object({
    groups: z.array(CustomNumbersGroupSchema).max(10),
  })
  .strict()

const CustomCalendarDateSchema = z.union([
  z.iso.date(),
  z.iso.datetime({ offset: true }),
])

const CustomCalendarEventSchema = z
  .object({
    title: z.string().trim().min(1).max(300),
    startsAt: CustomCalendarDateSchema,
    endsAt: CustomCalendarDateSchema.nullable(),
    allDay: z.boolean(),
    location: z.string().trim().min(1).max(160).nullable(),
    description: z.string().trim().min(1).max(600).nullable(),
    url: z
      .url()
      .refine((value) => ['http:', 'https:'].includes(new URL(value).protocol), {
        message: 'Calendar event URLs must use HTTP or HTTPS.',
      })
      .nullable(),
    actions: CustomWidgetSuggestedActionsSchema,
  })
  .strict()

const CustomCalendarPayloadSchema = z
  .object({
    events: z.array(CustomCalendarEventSchema).max(20),
  })
  .strict()

export const CustomFeedWidgetConnectionSchema = z
  .object({
    id: z.string().trim().min(1).max(200),
    name: z.string().trim().min(1).max(160),
    mcpServerName: z.string().trim().min(1).max(200).nullable(),
  })
  .strict()

export const CustomFeedWidgetRefreshInputSchema = z
  .object({
    runId: z.uuid(),
    instructions: z.string().trim().min(1).max(8_000),
    connections: z.array(CustomFeedWidgetConnectionSchema).min(1).max(20),
    display: z.enum(['feed', 'numbers', 'metrics', 'numbers-grid', 'bar-chart', 'line-charts', 'calendar']),
  })
  .strict()

const CustomFeedWidgetResultSchema = z.discriminatedUnion('display', [
  ...Object.entries(CUSTOM_METRIC_FORMAT_SCHEMAS).map(([display, schema]) => schema.extend({ display: z.literal(display), updatedAt: z.iso.datetime() })),
  z
    .object({
      display: z.literal('feed'),
      updatedAt: z.iso.datetime(),
      items: z.array(CustomFeedItemSchema),
    })
    .strict(),
  z
    .object({
      display: z.literal('numbers'),
      updatedAt: z.iso.datetime(),
      groups: z.array(CustomNumbersGroupSchema).max(10),
    })
    .strict(),
  z
    .object({
      display: z.literal('metrics'),
      updatedAt: z.iso.datetime(),
      groups: z.array(CustomMetricGroupSchema).max(6),
    })
    .strict(),
  z
    .object({
      display: z.literal('calendar'),
      updatedAt: z.iso.datetime(),
      events: z.array(CustomCalendarEventSchema).max(20),
    })
    .strict(),
])

export { CustomFeedWidgetResultSchema }

const CustomWidgetDisplaySchema = z.enum([
  'feed',
  'numbers',
  'metrics',
  'numbers-grid',
  'bar-chart',
  'line-charts',
  'calendar',
])
const CustomWidgetLayoutSchema = z.enum([
  'feed-list',
  'numbers-highlight',
  'metrics-grid',
  'numbers-grid',
  'bar-chart',
  'line-charts',
  'calendar-agenda',
  'calendar-itinerary',
  'calendar-days',
])

const CustomFeedWidgetConfigSchema = z
  .object({
    id: z.string().trim().min(1),
    templateId: z.string().trim().min(1).nullable(),
    name: z.string().trim().min(1),
    instructions: z.string().trim().min(1),
    connectionIds: z.array(z.string().trim().min(1)).min(1),
    display: CustomWidgetDisplaySchema,
    layout: CustomWidgetLayoutSchema,
  })
  .strict()
  .refine(
    (config) =>
      (config.display === 'feed' && config.layout === 'feed-list') ||
      (config.display === 'numbers' && config.layout === 'numbers-highlight') ||
      (config.display === 'metrics' && config.layout === 'metrics-grid') ||
      (Object.hasOwn(CUSTOM_METRIC_FORMAT_SCHEMAS, config.display) && config.layout === config.display) ||
      (config.display === 'calendar' &&
        ['calendar-agenda', 'calendar-itinerary', 'calendar-days'].includes(
          config.layout,
        )),
    { message: 'Custom widget layout must match its result type.' },
  )

const CustomWidgetRefreshStateSchema = z.object({
  intervalMinutes: z.number().refine(isCustomWidgetRefreshInterval, {
    message: 'Choose a supported widget refresh interval.',
  }).default(DEFAULT_CUSTOM_WIDGET_REFRESH_INTERVAL_MINUTES),
  nextRefreshAt: z.iso.datetime().nullable(),
  pauseReason: z.string().min(1).nullable(),
}).strict()

export const CustomFeedWidgetInstanceSchema = z
  .object({
    boardId: z.string().trim().min(1),
    minimized: z.boolean(),
    config: CustomFeedWidgetConfigSchema,
    refreshState: CustomWidgetRefreshStateSchema.optional(),
    result: CustomFeedWidgetResultSchema.nullable(),
    position: z
      .object({
        x: z.number().nonnegative(),
        y: z.number().nonnegative(),
      })
      .strict(),
  })
  .strict()
  .refine(
    (instance) =>
      instance.result === null ||
      instance.result.display === instance.config.display,
    { message: 'Custom widget result type must match its configuration.' },
  )
  .transform((instance) => ({
    ...instance,
    // Accept the previous desktop's widget shape when importing saved data.
    refreshState: instance.refreshState ?? createCustomWidgetRefreshState(instance.result?.updatedAt ?? null),
  }))

export const CustomWidgetSelectionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('metric-point'), groupIndex: z.number().int().min(0).max(5), metricIndex: z.number().int().min(0).max(5), pointIndex: z.number().int().min(0).max(30) }).strict(),
  z
    .object({
      kind: z.literal('feed-item'),
      itemIndex: z.number().int().nonnegative(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('numbers-value'),
      groupIndex: z.number().int().nonnegative().max(9),
      valueIndex: z.number().int().nonnegative().max(7),
    })
    .strict(),
  z
    .object({
      kind: z.literal('metric-value'),
      groupIndex: z.number().int().nonnegative().max(5),
      metricIndex: z.number().int().nonnegative().max(35),
    })
    .strict(),
  z
    .object({
      kind: z.literal('calendar-event'),
      eventIndex: z.number().int().nonnegative().max(19),
    })
    .strict(),
])

export const MAX_CUSTOM_WIDGET_SELECTIONS = 80

export function addCustomWidgetSelectionIssues(
  input,
  context,
  pathPrefix = ['selections'],
) {
  const selectionKeys = new Set()
  input.selections.forEach((selection, index) => {
    const selectionKey = getCustomWidgetSelectionKey(selection)
    if (selectionKeys.has(selectionKey)) {
      context.addIssue({
        code: 'custom',
        path: [...pathPrefix, index],
        message: 'Each selected widget item must be unique.',
      })
    } else {
      selectionKeys.add(selectionKey)
    }

    if (!isCustomWidgetSelectionPresent(input.result, selection)) {
      context.addIssue({
        code: 'custom',
        path: [...pathPrefix, index],
        message: 'The selected widget item is not present in this result.',
      })
    }
  })
}

export const CustomWidgetQuestionInputSchema = z
  .object({
    runId: z.uuid().optional(),
    widgetName: z.string().trim().min(1).max(160),
    instructions: z.string().trim().min(1).max(8_000),
    connections: z.array(CustomFeedWidgetConnectionSchema).min(1).max(20),
    result: CustomFeedWidgetResultSchema,
    selections: z
      .array(CustomWidgetSelectionSchema)
      .max(MAX_CUSTOM_WIDGET_SELECTIONS),
    history: z
      .array(
        z
          .object({
            question: z.string().trim().min(1).max(2_000),
            answer: z.string().trim().min(1).max(4_000),
          })
          .strict(),
      )
      .max(6),
    question: z.string().trim().min(1).max(2_000),
  })
  .strict()
  .superRefine((input, context) => {
    addCustomWidgetSelectionIssues(input, context)
  })

export const CustomWidgetQuestionResultSchema = z
  .object({
    answer: z.string().trim().min(1).max(4_000),
  })
  .strict()

const CustomWidgetRecommendationConnectedConnectionSchema =
  CustomFeedWidgetConnectionSchema.extend({
    description: z.string().trim(),
  }).strict()

const CustomWidgetRecommendationSourceSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('connection'),
      connectionId: z.string().trim().min(1).max(200),
    })
    .strict(),
  z
    .object({
      kind: z.literal('composio'),
      toolkitSlug: ComposioToolkitSlugSchema,
    })
    .strict(),
])

const CustomWidgetRecommendationSourcesSchema = z
  .array(CustomWidgetRecommendationSourceSchema)
  .min(1)
  .max(20)
  .refine((sources) => new Set(sources.map((source) =>
    source.kind === 'connection' ? `connection:${source.connectionId}` : `composio:${source.toolkitSlug}`,
  )).size === sources.length, { message: 'Widget sources must be unique.' })

const CustomWidgetRecommendationSchema = z
  .object({
    id: z.string().trim().min(1).max(100),
    templateId: z.string().trim().min(1).max(100).nullable(),
    integrations: z.array(ComposioIntegrationDetailSchema).optional(),
    name: z.string().trim().min(1).max(48),
    description: z.string().trim().min(1).max(240),
    instructions: z.string().trim().min(1).max(8_000),
    display: z.enum(['feed', 'numbers', 'metrics', 'numbers-grid', 'bar-chart', 'line-charts', 'calendar']),
    sources: CustomWidgetRecommendationSourcesSchema,
    sampleResult: CustomFeedWidgetResultSchema,
  })
  .strict()
  .refine(
    (recommendation) =>
      recommendation.display === recommendation.sampleResult.display,
    {
      message: 'The recommendation layout must match its sample result.',
      path: ['sampleResult', 'display'],
    },
  )

const CustomWidgetRecommendationCatalogTemplateSchema = z
  .object({
    id: z.string().trim().min(1).max(100),
    name: z.string().trim().min(1).max(48),
    description: z.string().trim().min(1).max(240),
    connectionNames: z.array(z.string().trim().min(1).max(160)).min(1).max(20),
    featured: z.boolean(),
    searchTerms: z.array(z.string().trim().min(1).max(80)).max(20),
    instructions: z.string().trim().min(1).max(8_000),
    display: z.enum(['feed', 'numbers', 'metrics', 'numbers-grid', 'bar-chart', 'line-charts', 'calendar']),
    sources: CustomWidgetRecommendationSourcesSchema,
    sampleResult: CustomFeedWidgetResultSchema,
  })
  .strict()
  .refine(
    (template) => template.display === template.sampleResult.display,
    {
      message: 'The catalog template layout must match its sample result.',
      path: ['sampleResult', 'display'],
    },
  )

export const CustomWidgetRecommendationInputSchema = z
  .object({
    runId: z.uuid(),
    connectedConnections: z
      .array(CustomWidgetRecommendationConnectedConnectionSchema)
      .max(100),
    catalogTemplates: z
      .array(CustomWidgetRecommendationCatalogTemplateSchema)
      .max(100),
    threadId: z.string().trim().min(1).nullable(),
    recommendations: z.array(CustomWidgetRecommendationSchema).max(4),
    message: z.string().trim().min(1).max(2_000),
  })
  .strict()
  .refine(
    (input) =>
      new Set(input.catalogTemplates.map((template) => template.id)).size ===
      input.catalogTemplates.length,
    {
      message: 'Catalog template IDs must be unique.',
      path: ['catalogTemplates'],
    },
  )

export const CustomWidgetConversationTurnResultSchema = z
  .object({
    runId: z.string().trim().min(1),
    threadId: z.string().trim().min(1),
    assistantMessage: z.string(),
  })
  .strict()

const CustomWidgetRecommendationSampleResultSchema = z.discriminatedUnion(
  'display',
  [
    z
      .object({
        display: z.literal('feed'),
        items: z.array(CustomFeedItemSchema),
      })
      .strict(),
    z
      .object({
        display: z.literal('numbers'),
        groups: z.array(CustomNumbersGroupSchema).max(10),
      })
      .strict(),
    ...Object.entries(CUSTOM_METRIC_FORMAT_SCHEMAS).map(([display, schema]) => schema.extend({ display: z.literal(display) })),
    z
      .object({
        display: z.literal('calendar'),
        events: z.array(CustomCalendarEventSchema).max(20),
      })
      .strict(),
  ],
)

const CustomWidgetRecommendationModelCatalogItemSchema = z
  .object({
    kind: z.literal('template'),
    templateId: z.string().trim().min(1).max(100),
  })
  .strict()

const CustomWidgetRecommendationModelCustomItemSchema = z
  .object({
    kind: z.literal('custom'),
    id: z.string().trim().min(1).max(100),
    name: z.string().trim().min(1).max(48),
    description: z.string().trim().min(1).max(240),
    instructions: z.string().trim().min(1).max(8_000),
    display: z.enum(['feed', 'numbers', 'numbers-grid', 'bar-chart', 'line-charts', 'calendar']),
    sources: CustomWidgetRecommendationSourcesSchema,
    sampleResult: CustomWidgetRecommendationSampleResultSchema,
  })
  .strict()
  .refine(
    (recommendation) =>
      recommendation.display === recommendation.sampleResult.display,
    {
      message: 'The recommendation layout must match its sample result.',
      path: ['sampleResult', 'display'],
    },
  )

const CustomWidgetRecommendationSubmissionItemSchema = z.discriminatedUnion(
  'kind',
  [
    CustomWidgetRecommendationModelCatalogItemSchema,
    CustomWidgetRecommendationModelCustomItemSchema,
  ],
)

export const CustomWidgetRecommendationSubmissionSchema = z
  .object({
    recommendations: z.array(CustomWidgetRecommendationSubmissionItemSchema).max(4),
  })
  .strict()
  .refine(
    ({ recommendations }) => new Set(recommendations.map((item) =>
      item.kind === 'template' ? item.templateId : item.id,
    )).size === recommendations.length,
    { message: 'Recommendation IDs must be unique.', path: ['recommendations'] },
  )

export const CustomWidgetRecommendationAppendSubmissionSchema = z
  .object({
    recommendation: CustomWidgetRecommendationSubmissionItemSchema,
  })
  .strict()

function parseCustomWidgetJson(text, emptyMessage, invalidMessage) {
  const responseText = stripResultOutputMarkup(text).trim()
  if (!responseText) {
    throw new Error(emptyMessage)
  }

  try {
    return JSON.parse(responseText)
  } catch {
    throw new Error(invalidMessage)
  }
}

function requireTwoGeneratedActions(result) {
  const actions =
    result.display === 'feed'
      ? result.items.map((item) => item.actions)
      : result.display === 'calendar'
        ? result.events.map((event) => event.actions)
      : (result.display === 'numbers' ? result.groups : getCustomWidgetMetricGroups(result)).flatMap((group) =>
          result.display === 'numbers'
            ? group.values.map((value) => value.actions)
            : group.metrics.flatMap((metric) => 'history' in metric
              ? [metric.actions, ...metric.history.points.map((point) => point.actions)]
              : [metric.actions]),
        )

  if (actions.some((value) => value.length !== 2)) {
    throw new Error(
      'Codex must return exactly two suggested actions for every widget item, value, or event.',
    )
  }

  return result
}

export function parseCustomFeedWidgetSubmittedResult(parsed, updatedAt, display) {
  if (Object.hasOwn(CUSTOM_METRIC_FORMAT_SCHEMAS, display)) {
    const payload = CUSTOM_METRIC_FORMAT_SCHEMAS[display].parse(parsed)
    return requireTwoGeneratedActions(CustomFeedWidgetResultSchema.parse({ display, updatedAt, ...payload }))
  }

  if (display === 'feed') {
    const payload = CustomFeedPayloadSchema.parse(parsed)
    return requireTwoGeneratedActions(
      CustomFeedWidgetResultSchema.parse({
        display,
        updatedAt,
        items: payload.items,
      }),
    )
  }

  if (display === 'numbers') {
    const payload = CustomNumbersPayloadSchema.parse(parsed)
    return requireTwoGeneratedActions(
      CustomFeedWidgetResultSchema.parse({
        display,
        updatedAt,
        groups: payload.groups,
      }),
    )
  }

  if (display === 'metrics') {
    const payload = CustomMetricsPayloadSchema.parse(parsed)
    return requireTwoGeneratedActions(
      CustomFeedWidgetResultSchema.parse({
        display,
        updatedAt,
        groups: payload.groups,
      }),
    )
  }

  if (display === 'calendar') {
    const payload = CustomCalendarPayloadSchema.parse(parsed)
    return requireTwoGeneratedActions(
      CustomFeedWidgetResultSchema.parse({
        display,
        updatedAt,
        events: payload.events,
      }),
    )
  }

  throw new Error(`Unsupported custom widget display: ${String(display)}`)
}

export function parseCustomFeedWidgetAssistantResponse(text, updatedAt, display) {
  return parseCustomFeedWidgetSubmittedResult(
    parseCustomWidgetJson(
      text,
      'Codex did not return custom widget data.',
      'Codex returned invalid custom widget JSON.',
    ),
    updatedAt,
    display,
  )
}

export function parseCustomWidgetQuestionAssistantResponse(text) {
  return CustomWidgetQuestionResultSchema.parse(
    parseCustomWidgetJson(
      text,
      'Codex did not answer the widget question.',
      'Codex returned invalid widget question JSON.',
    ),
  )
}

export function parseCustomWidgetRecommendationSubmission(value, input, updatedAt) {
  const parsed = CustomWidgetRecommendationSubmissionSchema.parse(value)
  const catalogTemplatesById = new Map(
    input.catalogTemplates.map((template) => [template.id, template]),
  )
  const connectedConnectionIds = new Set(
    input.connectedConnections.map((connection) => connection.id),
  )
  for (const recommendation of parsed.recommendations) {
    if (recommendation.kind === 'template') {
      if (!catalogTemplatesById.has(recommendation.templateId)) {
        throw new Error('Codex selected an unknown widget template.')
      }
      continue
    }
    if (catalogTemplatesById.has(recommendation.id)) {
      throw new Error('Codex reused a catalog template ID for a custom widget.')
    }
    for (const source of recommendation.sources) {
      if (
        source.kind === 'connection' &&
        !connectedConnectionIds.has(source.connectionId)
      ) {
        throw new Error(
          'Codex selected a connection that is not currently connected.',
        )
      }
    }
  }

  return {
    recommendations: parsed.recommendations.map((recommendation) => {
      if (recommendation.kind === 'template') {
        const template = catalogTemplatesById.get(recommendation.templateId)
        return {
          id: template.id,
          templateId: template.id,
          name: template.name,
          description: template.description,
          instructions: template.instructions,
          display: template.display,
          sources: template.sources,
          sampleResult: {
            ...template.sampleResult,
            updatedAt,
          },
        }
      }

      const { kind: _kind, ...customRecommendation } = recommendation
      return {
        ...customRecommendation,
        templateId: null,
        sampleResult: {
          ...customRecommendation.sampleResult,
          updatedAt,
        },
      }
    }).map((recommendation) => CustomWidgetRecommendationSchema.parse(recommendation)),
  }
}

export function parseCustomWidgetRecommendationAppendSubmission(value, input, updatedAt) {
  const parsed = CustomWidgetRecommendationAppendSubmissionSchema.parse(value)
  return parseCustomWidgetRecommendationSubmission(
    { recommendations: [parsed.recommendation] },
    input,
    updatedAt,
  ).recommendations[0]
}

export function getCustomFeedWidgetAssistantText(event) {
  if (event?.type !== 'agent.output' || !event.parsed || typeof event.parsed !== 'object') {
    return ''
  }

  const parsed = event.parsed
  if (
    parsed.method === 'item/completed' &&
    parsed.params?.item?.type === 'agentMessage' &&
    typeof parsed.params.item.text === 'string'
  ) {
    return stripResultOutputMarkup(parsed.params.item.text).trim()
  }

  if (
    parsed.type === 'item.completed' &&
    parsed.item?.type === 'agent_message' &&
    typeof parsed.item.text === 'string'
  ) {
    return stripResultOutputMarkup(parsed.item.text).trim()
  }

  if (parsed.type === 'agent_message' && typeof parsed.message === 'string') {
    return stripResultOutputMarkup(parsed.message).trim()
  }

  return ''
}

function getCompletedCustomWidgetToolItem(event) {
  if (
    event?.type !== 'agent.output' ||
    !event.parsed ||
    typeof event.parsed !== 'object'
  ) {
    return null
  }

  const parsed = event.parsed
  if (parsed.method === 'item/completed') {
    return parsed.params?.item ?? null
  }

  if (parsed.type === 'item.completed') {
    return parsed.item ?? null
  }

  return null
}

export function didCustomFeedWidgetUseSelectedConnection(event, connections) {
  return getCustomFeedWidgetSelectedConnectionToolOutcome(event, connections) === 'success'
}

export function getCustomFeedWidgetSelectedConnectionToolOutcome(
  event,
  connections,
) {
  const item = getCompletedCustomWidgetToolItem(event)
  if (!item) {
    return null
  }

  if (item.type === 'webSearch' || item.type === 'web_search') {
    if (!connections.some((connection) => connection.id === '__builtin_web_search')) {
      return null
    }
    return item.error || item.status === 'failed' ? 'failure' : 'success'
  }

  if (item.type !== 'mcpToolCall' && item.type !== 'mcp_tool_call') {
    return null
  }

  const serverName =
    typeof item.server === 'string'
      ? item.server
      : typeof item.server_name === 'string'
        ? item.server_name
        : ''
  if (!serverName) {
    return null
  }

  if (!connections.some((connection) => connection.mcpServerName === serverName)) {
    return null
  }

  return item.error || item.status === 'failed' ? 'failure' : 'success'
}

export async function resolveCustomWidgetRecommendationIntegrations(update, readIntegration) {
  // Catalog templates already supply connection details to the renderer.
  const slugsByCard = update.recommendations.map((recommendation) => {
    if (recommendation.templateId) return []
    return recommendation.sources.flatMap((source) =>
      source.kind === 'composio' ? [source.toolkitSlug] : [],
    )
  })
  const slugs = [...new Set(slugsByCard.flat())]
  const integrations = new Map(await Promise.all(slugs.map(async (slug) => {
    const integration = ComposioIntegrationDetailSchema.parse(await readIntegration(slug))
    if (integration.toolkitSlug !== slug) throw new Error('The integration lookup returned the wrong app.')
    return [slug, integration]
  })))
  return {
    recommendations: update.recommendations.map((recommendation, index) => ({
      ...recommendation,
      integrations: slugsByCard[index].map((slug) => integrations.get(slug)),
    })),
  }
}

export async function resolveCustomWidgetRecommendationIntegration(recommendation, readIntegration) {
  const resolved = await resolveCustomWidgetRecommendationIntegrations(
    { recommendations: [recommendation] },
    readIntegration,
  )
  return resolved.recommendations[0]
}
