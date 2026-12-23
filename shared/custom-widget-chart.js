import { z } from 'zod'
import { CustomMetricHistorySchema } from './custom-widget-metrics.js'

// Import-only contract for daily charts saved by the os branch before Metrics.
export const CustomChartPayloadSchema = CustomMetricHistorySchema.pick({
  periodLabel: true,
  currency: true,
  points: true,
}).extend({
  label: z.string().trim().min(1).max(80),
}).strict()

export const CustomChartResultSchema = CustomChartPayloadSchema.extend({
  display: z.literal('chart'),
  updatedAt: z.iso.datetime(),
})

export function migrateLegacyCustomChartResult(value) {
  const result = CustomChartResultSchema.parse(value)
  return {
    display: 'metrics',
    updatedAt: result.updatedAt,
    groups: [{ columns: 1, metrics: [{
      label: result.label,
      actions: [],
      history: {
        aggregation: 'sum',
        periodLabel: result.periodLabel,
        currency: result.currency,
        comparison: null,
        points: result.points,
      },
      presentation: { chart: 'bar', highlight: 'highest' },
    }] }],
  }
}
