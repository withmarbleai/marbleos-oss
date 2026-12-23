import { z } from 'zod'
import { hasCurrentCustomWidgetSuggestedActions } from './custom-widget-actions.js'

export const CustomMetricActionsSchema = z.array(z.string().trim().max(40)).max(2).refine(hasCurrentCustomWidgetSuggestedActions)
const ActionsSchema = CustomMetricActionsSchema
const LabelSchema = z.string().trim().min(1).max(80)
const PeriodSchema = z.string().trim().min(1).max(120)

export const CustomMetricHistorySchema = z.object({
  aggregation: z.literal('sum'),
  periodLabel: PeriodSchema,
  currency: z.string().regex(/^[A-Z]{3}$/).nullable(),
  comparison: z.object({ value: z.number().finite().nonnegative(), periodLabel: PeriodSchema }).strict().nullable(),
  points: z.array(z.object({
    date: z.iso.date(),
    value: z.number().finite().nonnegative(),
    actions: ActionsSchema,
  }).strict()).max(31).refine(
    (points) => points.every((point, index) => index === 0 || point.date > points[index - 1].date),
    'Daily metric dates must be unique and in chronological order.',
  ).refine((points) => Number.isFinite(getMetricHistorySummary(points).total), 'The metric total must be finite.'),
}).strict()

export const CustomScalarMetricSchema = z.object({ label: LabelSchema, value: LabelSchema, detail: LabelSchema.nullable(), actions: ActionsSchema }).strict()

export const CustomMetricValueSchema = z.union([
  CustomScalarMetricSchema,
  z.object({
    label: LabelSchema,
    actions: ActionsSchema,
    history: CustomMetricHistorySchema,
    presentation: z.discriminatedUnion('chart', [
      z.object({ chart: z.literal('line') }).strict(),
      z.object({ chart: z.literal('bar'), highlight: z.enum(['highest', 'clicked', 'latest']) }).strict(),
    ]),
  }).strict(),
])

export const CustomMetricGroupSchema = z.object({
  title: z.string().trim().min(1).max(160).optional().describe('Legacy saved-result field. Omit from new results; group titles are not displayed.'),
  columns: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  metrics: z.array(CustomMetricValueSchema).min(1).max(6),
}).strict()

export const CustomMetricsPayloadSchema = z.object({ groups: z.array(CustomMetricGroupSchema).max(6) }).strict()

export function getMetricHistorySummary(points) {
  return { total: points.reduce((sum, point) => sum + point.value, 0), maximum: Math.max(0, ...points.map((point) => point.value)) }
}

export function createMetricNumberFormatter(currency) {
  return new Intl.NumberFormat('en-US', currency
    ? { style: 'currency', currency, maximumFractionDigits: 2 }
    : { maximumFractionDigits: 2 })
}

export function formatMetricNumber(value, currency) {
  return createMetricNumberFormatter(currency).format(value)
}

export function getMetricDisplayValue(metric) {
  if (!('history' in metric)) return metric.value
  if (metric.history.points.length === 0) return 'No data'
  return formatMetricNumber(getMetricHistorySummary(metric.history.points).total, metric.history.currency)
}

export function formatMetricDate(date) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

// New formats expose data only. Layout and chart presentation belong to Marble.
export const CustomChartSeriesSchema = CustomMetricHistorySchema.omit({ aggregation: true, comparison: true }).extend({
  label: LabelSchema,
  actions: ActionsSchema,
})
export const CustomNumbersGridPayloadSchema = z.object({ values: z.array(CustomScalarMetricSchema).max(36) }).strict()
export const CustomBarChartPayloadSchema = z.object({ series: CustomChartSeriesSchema }).strict()
export const CustomLineChartsPayloadSchema = z.object({ series: z.array(CustomChartSeriesSchema).max(6) }).strict()
export const CUSTOM_METRIC_FORMAT_SCHEMAS = {
  'numbers-grid': CustomNumbersGridPayloadSchema,
  'bar-chart': CustomBarChartPayloadSchema,
  'line-charts': CustomLineChartsPayloadSchema,
}

export function isMetricWidgetDisplay(display) {
  return display === 'metrics' || Object.hasOwn(CUSTOM_METRIC_FORMAT_SCHEMAS, display)
}

// Project current formats into the existing renderer and normalized SQLite rows.
// This is internal presentation data, never a model output contract.
export function getCustomWidgetMetricGroups(result) {
  if (!result) return []
  if (result.display === 'metrics') return result.groups
  if (result.display === 'numbers-grid') {
    if (!result.values.length) return []
    const count = result.values.length
    return [{ columns: count === 1 ? 1 : count === 3 ? 3 : 2, metrics: result.values }]
  }
  if (result.display === 'bar-chart' || result.display === 'line-charts') {
    const series = result.display === 'bar-chart' ? [result.series] : result.series
    if (!series.length) return []
    return [{ columns: series.length === 1 ? 1 : 2, metrics: series.map(({ label, actions, ...history }) => ({
      label, actions, history: { ...history, aggregation: 'sum', comparison: null },
      presentation: result.display === 'bar-chart' ? { chart: 'bar', highlight: 'highest' } : { chart: 'line' },
    })) }]
  }
  return []
}

export function metricGroupsToWidgetResult(display, updatedAt, groups) {
  if (display === 'metrics') return { display, updatedAt, groups }
  const metrics = groups.flatMap(group => group.metrics)
  if (display === 'numbers-grid') return { display, updatedAt, values: metrics }
  const series = metrics.map(({ label, actions, history }) => ({
    label, actions, periodLabel: history.periodLabel, currency: history.currency, points: history.points,
  }))
  if (display === 'bar-chart' && series.length !== 1) throw new Error('Stored Bar chart requires exactly one series.')
  const payload = display === 'bar-chart' ? { series: series[0] } : { series }
  return { display, updatedAt, ...CUSTOM_METRIC_FORMAT_SCHEMAS[display].parse(payload) }
}

export function isMetricWidgetResult(result) {
  return result != null && isMetricWidgetDisplay(result.display)
}
