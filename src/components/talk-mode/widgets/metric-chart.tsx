import { useId, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { formatMetricDate, getMetricHistorySummary } from '../../../../shared/custom-widget-metrics.js'
import './custom-metric-history.css'

type ChartProps = {
  showValues?: boolean
  points: CustomMetricHistory['points']
  label: string
  formatValue: (value: number) => string
  highlighted: number[]
  onPointClick?: (index: number, event: MouseEvent<HTMLButtonElement>) => void
}

function movePointFocus(event: KeyboardEvent<HTMLButtonElement>) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  const buttons = Array.from(event.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>('[data-metric-point]'))
  const index = buttons.indexOf(event.currentTarget)
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
    : Math.max(0, Math.min(buttons.length - 1, index + (event.key === 'ArrowRight' ? 1 : -1)))
  event.preventDefault()
  buttons[next]?.focus()
}

export function ChangeBadge({ first, last }: { first: number; last: number }) {
  if (first === 0) return <span>{last === 0 ? 'No change' : 'From zero'}</span>
  const delta = (last - first) / first * 100
  const Icon = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus
  return <span className="custom-metric-change" data-direction={delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat'}>
    <Icon size={14} aria-hidden="true" />{delta > 0 ? '+' : ''}{delta.toFixed(1)}%
  </span>
}

function ChartReadout({ point, formatValue, position }: {
  point: CustomMetricHistory['points'][number] | null
  formatValue: ChartProps['formatValue']
  position: { x: number; y: number; edge: 'start' | 'end' | 'middle' }
}) {
  return <span className="custom-metric-readout" aria-live="polite" data-edge={position.edge}
    style={{ left: `${position.x}%`, top: `${position.y}%` }}>
    {point && <strong>{formatValue(point.value)}</strong>}
  </span>
}

// Shared by the launch Storybook and app, including dated point actions.
export function TrendChart({ points, label, formatValue, highlighted, onPointClick, showValues = true }: ChartProps) {
  const fillId = useId()
  const [inspected, setInspected] = useState<number | null>(null)
  if (points.length === 0) return null
  const minimum = Math.min(...points.map((point) => point.value))
  const { maximum } = getMetricHistorySummary(points)
  const range = maximum - minimum
  const firstDate = Date.parse(points[0].date)
  const dateRange = Date.parse(points[points.length - 1].date) - firstDate
  const coords = points.map((point) => ({
    x: dateRange === 0 ? 160 : 8 + (Date.parse(point.date) - firstDate) / dateRange * 304,
    y: range === 0 ? 72 : 130 - (point.value - minimum) / range * 112,
  }))
  const line = coords.map(({ x, y }) => `${x},${y}`).join(' ')
  const activeIndex = Math.min(inspected ?? points.length - 1, points.length - 1)
  const activeCoord = coords[activeIndex]
  const activeEdge = points.length === 1 ? 'middle' : activeIndex === 0 ? 'start' : activeIndex === points.length - 1 ? 'end' : 'middle'

  return <div className="custom-metric-chart custom-metric-line" aria-label={label}>
    <ChartReadout point={!showValues || inspected === null ? null : points[activeIndex]} formatValue={formatValue}
      position={{ x: activeCoord.x / 320 * 100, y: activeCoord.y / 150 * 100,
        edge: activeEdge }} />
    {showValues && inspected !== null && <span className="custom-metric-point-date" data-edge={activeEdge}
      style={{ left: `${activeCoord.x / 320 * 100}%` }}>{formatMetricDate(points[activeIndex].date)}</span>}
    <svg viewBox="0 0 320 150" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="currentColor" stopOpacity="0.23" />
        <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
      </linearGradient></defs>
      {points.length > 1 && <polygon points={`${coords[0].x},146 ${line} ${coords[coords.length - 1].x},146`} fill={`url(#${fillId})`} />}
      <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {inspected !== null && <line x1={activeCoord.x} x2={activeCoord.x} y1="10" y2="146" className="custom-metric-crosshair" />}
      {coords.map((coord, index) => highlighted.includes(index) || index === activeIndex
        ? <circle key={points[index].date} cx={coord.x} cy={coord.y} r={highlighted.includes(index) ? 5 : 4} fill="currentColor" stroke="var(--talk-widget-background)" strokeWidth="2" /> : null)}
    </svg>
    {showValues && <div className="custom-metric-line-points">
      {points.map((point, index) => {
        const left = index === 0 ? 0 : (coords[index - 1].x + coords[index].x) / 2 / 320 * 100
        const right = index === points.length - 1 ? 100 : (coords[index].x + coords[index + 1].x) / 2 / 320 * 100
        return <button type="button" key={point.date} data-metric-point={index}
          style={{ left: `${left}%`, width: `${right - left}%` }} disabled={!onPointClick}
          aria-label={`${label}, ${point.date}: ${formatValue(point.value)}`} aria-pressed={highlighted.includes(index)}
          onMouseEnter={() => setInspected(index)} onMouseLeave={() => setInspected(null)}
          onFocus={() => setInspected(index)} onBlur={() => setInspected(null)}
          onKeyDown={movePointFocus} onClick={(event) => onPointClick?.(index, event)} />
      })}
    </div>}
  </div>
}

export function BarChart({ points, label, formatValue, highlighted, onPointClick, highlight, showValues = true }: ChartProps & {
  highlight: 'highest' | 'clicked' | 'latest'
}) {
  const [inspected, setInspected] = useState<number | null>(null)
  if (points.length === 0) return null
  const { maximum } = getMetricHistorySummary(points)
  return <div className="custom-metric-chart custom-metric-bar-chart" aria-label={label}>
    <div className="custom-metric-bars">
      {points.map((point, index) => {
        const highest = maximum > 0 && point.value === maximum
        const bright = highlight === 'latest' ? index === points.length - 1
          : highlight === 'highest' ? highest : highlighted.includes(index)
        const height = maximum === 0 ? 0 : point.value / maximum * 100
        return <button type="button" key={point.date} data-metric-point={index} data-highest={highest}
          aria-label={showValues ? `${label}, ${point.date}: ${formatValue(point.value)}${highest ? ' (highest)' : ''}` : label}
          aria-pressed={highlighted.includes(index)} disabled={!onPointClick}
          onMouseEnter={() => setInspected(index)} onMouseLeave={() => setInspected(null)}
          onFocus={() => setInspected(index)} onBlur={() => setInspected(null)}
          onKeyDown={movePointFocus} onClick={(event) => onPointClick?.(index, event)}>
          <span className="custom-metric-bar-track">
            <span className="custom-metric-bar" data-highlighted={bright} style={{ height: `${height}%` }} />
            {showValues && inspected === index && <>
              <ChartReadout point={point} formatValue={formatValue} position={{ x: 50, y: 100 - Math.max(2, height), edge: 'middle' }} />
              <span className="custom-metric-point-date" data-edge="middle" style={{ left: '50%' }}>{formatMetricDate(point.date)}</span>
            </>}
          </span>
        </button>
      })}
    </div>
  </div>
}
