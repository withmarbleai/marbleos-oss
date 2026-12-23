import { useMemo, type MouseEvent } from 'react'
import { createMetricNumberFormatter, getMetricHistorySummary } from '../../../../shared/custom-widget-metrics.js'
import { BarChart, ChangeBadge, TrendChart } from './metric-chart'
import './custom-metric-history.css'

export function CustomMetricHistory({ metric, selected, highlighted, onMetricClick, onPointClick, showValues = true }: {
  showValues?: boolean
  metric: CustomHistoryMetricValue
  selected: boolean
  highlighted: number[]
  onMetricClick?: (event: MouseEvent<HTMLButtonElement>) => void
  onPointClick?: (index: number, event: MouseEvent<HTMLButtonElement>) => void
}) {
  const { history, presentation } = metric
  const { points } = history
  const numberFormatter = useMemo(() => createMetricNumberFormatter(history.currency), [history.currency])
  const { total } = getMetricHistorySummary(points)
  const format = (value: number) => numberFormatter.format(value)

  if (points.length === 0) return (
    <section className="custom-history-metric" aria-label={metric.label}>
      <h3 className="custom-metric-label">{metric.label}</h3>
      {showValues && <p className="custom-metric-period">{history.periodLabel}</p>}
      <p className="custom-metric-empty">No daily measurements available</p>
    </section>
  )

  const chartProps = { points, label: metric.label, formatValue: format, highlighted, onPointClick, showValues }
  return (
    <section className="custom-history-metric" aria-label={metric.label} data-chart={presentation.chart}>
      <button type="button" className="custom-metric-headline" disabled={!onMetricClick}
        aria-label={showValues ? `${metric.label}: ${format(total)}` : metric.label} aria-pressed={selected} onClick={onMetricClick}>
        <span className="custom-metric-label">{metric.label}</span>
        {showValues && <span className="custom-metric-period">{history.periodLabel}</span>}
        {showValues && <span className="custom-metric-total">{format(total)}</span>}
      </button>
      {showValues && (points.length > 1 ? <div className="custom-metric-comparison">
        <ChangeBadge first={points[0].value} last={points[points.length - 1].value} />
      </div> : <p className="custom-metric-summary">Total of shown days</p>)}
      {presentation.chart === 'line' ? <TrendChart {...chartProps} />
        : <BarChart {...chartProps} highlight={presentation.highlight} />}
    </section>
  )
}
