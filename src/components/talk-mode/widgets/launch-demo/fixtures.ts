import { getCustomWidgetMetricGroups } from '../../../../../shared/custom-widget-metrics.js'
// Fictional complete UTC days, shared by the Storybook launch widgets.
export const DEMO_DATES = Array.from({ length: 7 }, (_, index) =>
  new Date(Date.UTC(2026, 7, 30 + index)).toISOString().slice(0, 10),
)
export const DEMO_PERIOD = 'Aug 30 - Sep 5, 2026'
const UPDATED_AT = '2026-09-06T00:00:00.000Z'

export const WEBSITE_ACTIVITY: CustomLineChartsWidgetResult = {
  display: 'line-charts', updatedAt: UPDATED_AT,
  series: [
    { label: 'Pageviews', values: [84, 96, 110, 136, 168, 202, 244] },
    { label: 'Download clicks', values: [2, 3, 3, 5, 6, 8, 11] },
  ].map((metric): CustomChartSeries => ({
    label: metric.label,
    actions: ['Explain weekly change', 'Compare traffic sources'],
    periodLabel: DEMO_PERIOD, currency: null,
    points: metric.values.map((value, index) => ({ date: DEMO_DATES[index], value,
      actions: ['Compare traffic sources', 'Compare previous day'] })),
  })),
}

const SPIKE_DATE = '2026-09-03'
const SPIKE_ACTIONS = ['Explain this spike', 'Compare with yesterday']
const SPIKE_SERVICES = [
  { name: 'Cloud Run', previous: 3.14, current: 6.74 },
  { name: 'Other services', previous: 4.00, current: 4.60 },
]
const previousSpend = SPIKE_SERVICES.reduce((sum, service) => sum + service.previous, 0)
const spikeSpend = SPIKE_SERVICES.reduce((sum, service) => sum + service.current, 0)
const increase = spikeSpend - previousSpend
const dollars = (value: number) => `$${value.toFixed(2)}`

export const SPEND_SERIES: CustomChartSeries = {
  label: 'Spend before credits', actions: ['Break down services', 'Explain weekly spend'],
  periodLabel: DEMO_PERIOD, currency: 'USD',
  points: [5.42, 6.08, 5.71, previousSpend, spikeSpend, 6.56, 6.03].map((value, index) => ({
    date: DEMO_DATES[index], value,
    actions: DEMO_DATES[index] === SPIKE_DATE ? SPIKE_ACTIONS : ['Break down services', 'Explain daily spend'],
  })),
}
export const CLOUD_SPEND: CustomBarChartWidgetResult = {
  display: 'bar-chart', updatedAt: UPDATED_AT, series: SPEND_SERIES,
}

export function getDemoAnswer(result: CustomWidgetResult, selections: CustomWidgetSelection[], question: string) {
  const points = selections.flatMap((selection) => {
    if (selection.kind !== 'metric-point') return []
    const metric = getCustomWidgetMetricGroups(result)[selection.groupIndex].metrics[selection.metricIndex]
    return 'history' in metric ? [{ label: metric.label, ...metric.history.points[selection.pointIndex] }] : []
  })
  if (points.length === 1 && points[0].label === SPEND_SERIES.label && points[0].date === SPIKE_DATE) {
    if (question === SPIKE_ACTIONS[0]) {
      const breakdown = SPIKE_SERVICES.map((service) =>
        `${service.name}: +${dollars(service.current - service.previous)}`,
      ).join('; ')
      return `Demo only. Fictional billing data; no account queried.\n\nSpend rose ${dollars(increase)} on Sep 3, mainly from higher Cloud Run usage.\n\n${breakdown}.`
    }
    if (question === SPIKE_ACTIONS[1]) {
      return `Demo only. Fictional billing data; no account queried.\n\nSep 3: ${dollars(spikeSpend)} vs ${dollars(previousSpend)} on Sep 2.\n\nThat's ${dollars(increase)} more (+${(increase / previousSpend * 100).toFixed(0)}%).`
    }
  }
  return `Demo only. No account queried.\n\n${question}\n\n${points.length ? points.map((point) => `${point.label}, ${point.date}: ${point.value}`).join('\n') : 'The selected metrics in the displayed period.'}`
}
