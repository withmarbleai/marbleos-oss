import { useId, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, ChevronDown, ChevronUp, Minus, SlidersHorizontal } from 'lucide-react'
import {
  CUSTOM_WIDGET_FRAME_CLASS_NAME,
  CUSTOM_WIDGET_HEADER_CLASS_NAME,
  CUSTOM_WIDGET_HEADER_TITLE_CLASS_NAME,
  CustomWidgetConnectorIcon,
} from '../custom-feed-widget'
import type { TrendPoint } from './visual-widget-fixtures'

export function ExperimentFrame({
  title, iconUrl, children, settings, accent = 'mint', initialExpanded = true,
}: {
  title: string; iconUrl: string; children: ReactNode; settings?: ReactNode
  accent?: 'mint' | 'peach' | 'lilac' | 'blue'; initialExpanded?: boolean
}) {
  const [expanded, setExpanded] = useState(initialExpanded)
  const contentId = useId()
  return (
    <article className={`vw-card ${CUSTOM_WIDGET_FRAME_CLASS_NAME}`} data-accent={accent} aria-label={title}>
      <header className={`${CUSTOM_WIDGET_HEADER_CLASS_NAME} vw-card-header`}>
        <div className="flex min-w-0 items-center gap-2.5">
          <CustomWidgetConnectorIcon connection={{ iconUrl }} />
          <h2 className={CUSTOM_WIDGET_HEADER_TITLE_CLASS_NAME}>{title}</h2>
        </div>
        <div className="vw-header-controls">
          {settings && <details className="vw-settings">
            <summary className="vw-icon-button" aria-label={`Display options for ${title}`}><SlidersHorizontal size={14} /></summary>
            <div className="vw-settings-panel">{settings}</div>
          </details>}
          <button className="vw-icon-button" type="button" aria-expanded={expanded}
          aria-controls={contentId} aria-label={`${expanded ? 'Collapse' : 'Expand'} ${title}`}
          onClick={() => setExpanded(!expanded)}>
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
        </div>
      </header>
      {expanded && <div id={contentId}>{children}</div>}
    </article>
  )
}

export function ChoiceGroup<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { id: T; label: string }[]; onChange: (value: T) => void
}) {
  return (
    <div className="vw-choices" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.id} type="button" aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}>{option.label}</button>
      ))}
    </div>
  )
}

export function ChangeBadge({ current, previous, suffix = '%' }: {
  current: number; previous: number; suffix?: '%' | ' pts'
}) {
  if (previous === 0 && suffix === '%') return <span className="vw-muted">No prior comparison</span>
  const delta = suffix === '%' ? ((current - previous) / previous) * 100 : current - previous
  const Icon = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus
  return (
    <span className="vw-change" data-direction={delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat'}>
      <Icon size={14} aria-hidden="true" />
      {delta > 0 ? '+' : ''}{delta.toFixed(1)}{suffix}
    </span>
  )
}

export function TrendChart({ points, formatValue, label }: {
  points: TrendPoint[]; formatValue: (value: number) => string; label: string
}) {
  const fillId = useId()
  const [selected, setSelected] = useState<number | null>(null)
  if (points.length === 0) return <EmptyContent title="No history yet" detail="A trend will appear once there are measurements to compare." />
  const min = Math.min(...points.map((point) => point.value))
  const max = Math.max(...points.map((point) => point.value))
  const range = max - min
  const coords = points.map((point, index) => ({
    x: points.length === 1 ? 160 : 8 + index / (points.length - 1) * 304,
    y: range === 0 ? 72 : 130 - (point.value - min) / range * 112,
  }))
  const line = coords.map(({ x, y }) => `${x},${y}`).join(' ')
  const activeIndex = Math.min(selected ?? points.length - 1, points.length - 1)
  const active = points[activeIndex]
  const activeCoord = coords[activeIndex]
  return (
    <div className="vw-trend">
      <div className="vw-chart-readout" aria-live="polite" style={{ visibility: selected === null ? 'hidden' : 'visible' }}>
        <span>{active.label}</span><strong>{formatValue(active.value)}</strong>
      </div>
      <svg viewBox="0 0 320 150" className="vw-chart" role="slider" tabIndex={0}
        aria-label={label} aria-valuemin={0} aria-valuemax={points.length - 1}
        aria-valuenow={activeIndex} aria-valuetext={`${active.label}: ${formatValue(active.value)}`}
        onFocus={() => setSelected(points.length - 1)} onBlur={() => setSelected(null)}
        onKeyDown={(event) => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
          event.preventDefault()
          setSelected(event.key === 'Home' ? 0 : event.key === 'End' ? points.length - 1
            : Math.max(0, Math.min(points.length - 1, activeIndex + (event.key === 'ArrowRight' ? 1 : -1))))
        }}
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect()
          const x = (event.clientX - bounds.left) / bounds.width * 320
          setSelected(Math.max(0, Math.min(points.length - 1, Math.round((x - 8) / 304 * (points.length - 1)))))
        }} onPointerLeave={() => setSelected(null)}>
        <defs><linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.23" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient></defs>
        {[20, 76, 132].map((y) => <line key={y} x1="8" x2="312" y1={y} y2={y} className="vw-gridline" />)}
        {points.length > 1 && <polygon points={`${coords[0].x},146 ${line} ${coords.at(-1)!.x},146`} fill={`url(#${fillId})`} />}
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {selected !== null && <line x1={activeCoord.x} x2={activeCoord.x} y1="10" y2="146" className="vw-crosshair" />}
        <circle cx={activeCoord.x} cy={activeCoord.y} r="4" fill="currentColor" stroke="var(--talk-widget-background)" strokeWidth="2" />
      </svg>
    </div>
  )
}

export function EmptyContent({ title, detail }: { title: string; detail: string }) {
  return <div className="vw-empty"><strong>{title}</strong><p>{detail}</p></div>
}

export function ProgressBar({ value, max, label, style }: {
  value: number; max: number; label: string; style?: CSSProperties
}) {
  return <div className="vw-progress" role="progressbar" aria-label={label}
    aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} style={style}>
    <span style={{ width: `${Math.min(100, Math.max(0, value / max * 100))}%` }} />
  </div>
}
