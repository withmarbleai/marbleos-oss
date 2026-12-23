import type { ZodType } from 'zod'

export const CustomMetricActionsSchema: ZodType<string[]>
export const CustomMetricHistorySchema: ZodType<CustomMetricHistory>
export const CustomMetricValueSchema: ZodType<CustomMetricValue>
export const CustomMetricGroupSchema: ZodType<CustomMetricGroup>
export const CustomMetricsPayloadSchema: ZodType<{ groups: CustomMetricGroup[] }>
export function getMetricHistorySummary(points: Array<{ value: number }>): { total: number; maximum: number }
export function createMetricNumberFormatter(currency: string | null): Intl.NumberFormat
export function formatMetricNumber(value: number, currency: string | null): string
export function getMetricDisplayValue(metric: CustomMetricValue): string
export function formatMetricDate(date: string): string

export const CustomScalarMetricSchema: ZodType<CustomScalarMetricValue>
export const CustomChartSeriesSchema: ZodType<CustomChartSeries>
export const CustomNumbersGridPayloadSchema: ZodType<{ values: CustomScalarMetricValue[] }>
export const CustomBarChartPayloadSchema: ZodType<{ series: CustomChartSeries }>
export const CustomLineChartsPayloadSchema: ZodType<{ series: CustomChartSeries[] }>
export const CUSTOM_METRIC_FORMAT_SCHEMAS: {
  'numbers-grid': typeof CustomNumbersGridPayloadSchema
  'bar-chart': typeof CustomBarChartPayloadSchema
  'line-charts': typeof CustomLineChartsPayloadSchema
}
export function isMetricWidgetDisplay(display: unknown): display is 'metrics' | 'numbers-grid' | 'bar-chart' | 'line-charts'
export function getCustomWidgetMetricGroups(result: CustomWidgetResult | null | undefined): CustomMetricGroup[]
export function metricGroupsToWidgetResult(display: 'metrics' | 'numbers-grid' | 'bar-chart' | 'line-charts', updatedAt: string, groups: CustomMetricGroup[]): CustomMetricsWidgetResult | CustomNumbersGridWidgetResult | CustomBarChartWidgetResult | CustomLineChartsWidgetResult

export function isMetricWidgetResult(result: CustomWidgetResult | null | undefined): result is CustomMetricsWidgetResult | CustomNumbersGridWidgetResult | CustomBarChartWidgetResult | CustomLineChartsWidgetResult
