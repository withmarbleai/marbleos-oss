import type { ZodType } from 'zod'
export type CustomChartWidgetResult = {
  display: 'chart'
  updatedAt: string
  label: string
  periodLabel: string
  currency: string | null
  points: Array<{ date: string; value: number; actions: string[] }>
}
export const CustomChartPayloadSchema: ZodType<Omit<CustomChartWidgetResult, 'display' | 'updatedAt'>>
export const CustomChartResultSchema: ZodType<CustomChartWidgetResult>
export function migrateLegacyCustomChartResult(value: unknown): CustomMetricsWidgetResult
