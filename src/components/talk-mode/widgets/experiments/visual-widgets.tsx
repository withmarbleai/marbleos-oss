import { useState } from 'react'
import { Bookmark, ChevronLeft, ChevronRight, Play } from 'lucide-react'
import { STATIC_COMPOSIO_CATEGORY_CATALOG } from '../../composio-static-catalog'
import {
  GROWTH_SERIES, PRODUCT_SAMPLES, SALES_POINTS, VIDEO_SAMPLES,
  type TrendSeries, type VideoSample,
} from './visual-widget-fixtures'
import { ChangeBadge, ChoiceGroup, EmptyContent, ExperimentFrame, ProgressBar, TrendChart } from './visual-widget-parts'

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const number = new Intl.NumberFormat('en-US')
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const youtubeIcon = STATIC_COMPOSIO_CATEGORY_CATALOG.integrations.youtube.logoUrl
const shopifyIcon = STATIC_COMPOSIO_CATEGORY_CATALOG.integrations.shopify.logoUrl
const tiktokIcon = `${import.meta.env.BASE_URL}icons/apps/tiktok.png`

export function GrowthWidget({ series = GROWTH_SERIES }: { series?: TrendSeries[] }) {
  const [metric, setMetric] = useState(series[0].id)
  const selected = series.find((item) => item.id === metric)!
  const format = (value: number) => selected.format === 'currency' ? money.format(value) : number.format(value)
  // Subscriber counts are a snapshot; views are summed over the displayed intervals.
  const total = selected.points.length === 0 ? undefined : selected.aggregation === 'sum'
    ? selected.points.reduce((sum, point) => sum + point.value, 0)
    : selected.points.at(-1)?.value
  return (
    <ExperimentFrame title="Channel growth" iconUrl={youtubeIcon} accent={total !== undefined && total < selected.previous ? 'peach' : 'mint'}
      settings={series.length > 1 ? <ChoiceGroup label="Growth metric" value={metric} options={series} onChange={setMetric} /> : undefined}>
      <div className="vw-body">
        <div className="vw-meta"><span>{selected.label}</span><span>Aug 8 - Sep 4</span></div>
        {total === undefined ? <EmptyContent title="No measurements yet" detail="Connect a history of measurements to see growth over time." /> : <>
          <div className="vw-headline">{selected.format === 'currency' ? money.format(total) : compact.format(total)}</div>
          <div className="vw-comparison"><ChangeBadge current={total} previous={selected.previous} />{selected.previous !== 0 && <span>{selected.comparisonLabel}</span>}</div>
          <TrendChart key={metric} points={selected.points} formatValue={format} label={`${selected.chartCaption}. Use left and right arrows to inspect.`} />
        </>}
      </div>
    </ExperimentFrame>
  )
}

export function PerformanceWidget({ items = VIDEO_SAMPLES, showSummary = false }: { items?: VideoSample[]; showSummary?: boolean }) {
  const [metric, setMetric] = useState<'views' | 'retention'>('views')
  const sorted = items.toSorted((a, b) => b[metric] - a[metric])
  return (
    <ExperimentFrame title="Top videos" iconUrl={youtubeIcon} accent="lilac"
      settings={<ChoiceGroup label="Rank videos by" value={metric} onChange={setMetric}
        options={[{ id: 'views', label: 'Views' }, { id: 'retention', label: 'Average viewed %' }]} />}>
      <div className="vw-body">
        <div className="vw-meta"><span>{showSummary ? 'Views in the last 7 days' : 'Last 28 days'}</span></div>
        {showSummary && items.length > 0 && <div className="mb-6">
          <p className="vw-headline">{compact.format(items.reduce((total, item) => total + item.views, 0))}</p>
          <p className="vw-muted mt-2">Across these {items.length} videos</p>
        </div>}
        {sorted.length === 0 ? <EmptyContent title="No videos in this period" detail="Published videos will appear here with their performance." /> :
          <ol className="vw-video-list" aria-label={`Videos ranked by ${metric === 'views' ? 'views' : 'average viewed percentage'}`}>
            {sorted.map((item) => (
              <li key={item.id}>
                <div className="vw-thumbnail">
                  <img src={item.image} alt="" loading="lazy" />
                </div>
                <div className="vw-video-details">
                  <p className="vw-video-title">{item.title}</p>
                  <div className="vw-video-measure"><strong>{metric === 'views' ? compact.format(item.views) : `${item.retention}%`}</strong>
                    <span>{metric === 'views' ? 'views' : 'avg viewed'}</span></div>
                </div>
              </li>
            ))}
          </ol>}
      </div>
    </ExperimentFrame>
  )
}

export function MediaWidget({ items = VIDEO_SAMPLES }: { items?: VideoSample[] }) {
  const [index, setIndex] = useState(0)
  const [saved, setSaved] = useState<string[]>([])
  const item = items[Math.min(index, items.length - 1)]
  const isSaved = item ? saved.includes(item.id) : false
  const navigate = (direction: number) => setIndex((current) => Math.max(0, Math.min(items.length - 1, current + direction)))
  return (
    <ExperimentFrame title="Worth a watch" iconUrl={tiktokIcon} accent="peach">
      {!item ? <EmptyContent title="No clips yet" detail="Saved discoveries will appear here." /> : <>
        <div className="vw-poster" aria-roledescription="carousel" aria-label="Video posters"
          tabIndex={0} onKeyDown={(event) => {
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
              event.preventDefault()
              navigate(event.key === 'ArrowRight' ? 1 : -1)
            }
          }}>
          <img className="vw-poster-image" src={item.image} alt={`Sample poster for ${item.title}`} />
          <div className="vw-poster-top"><span className="vw-glass-label">{item.duration}</span></div>
          <div className="vw-play-mark" aria-hidden="true"><Play size={25} fill="currentColor" /></div>
          <div className="vw-poster-copy" aria-live="polite">
            <span>{item.creator}</span><h3>{item.title}</h3>
          </div>
        </div>
        <div className="vw-body vw-media-bottom">
          <div className="vw-carousel-controls">
            <button className="vw-icon-button" aria-label={isSaved ? 'Unsave clip' : 'Save clip'} aria-pressed={isSaved}
              onClick={() => setSaved((current) => isSaved ? current.filter((id) => id !== item.id) : [...current, item.id])}>
              <Bookmark size={17} fill={isSaved ? 'currentColor' : 'none'} />
            </button>
            <div className="vw-carousel-pagination">
              <button className="vw-icon-button" aria-label="Previous clip" disabled={index === 0} onClick={() => navigate(-1)}><ChevronLeft size={18} /></button>
              <span aria-live="polite">{index + 1} <span className="vw-muted">of {items.length}</span></span>
              <button className="vw-icon-button" aria-label="Next clip" disabled={index === items.length - 1} onClick={() => navigate(1)}><ChevronRight size={18} /></button>
            </div>
          </div>
        </div>
      </>}
    </ExperimentFrame>
  )
}

export function RankedProductsWidget() {
  return (
    <ExperimentFrame title="Bestsellers" iconUrl={shopifyIcon} accent="peach">
      <div className="vw-body">
        <div className="vw-meta"><span>Revenue by product</span><span>This week</span></div>
        <ol className="vw-product-list">
          {PRODUCT_SAMPLES.map((product) => <li key={product.label}>
            <div className="vw-product-label"><span>{product.label}</span><strong>{money.format(product.value)}</strong></div>
            <ProgressBar value={product.value} max={PRODUCT_SAMPLES[0].value} label={`${product.label}: ${money.format(product.value)}, relative to highest revenue`} />
          </li>)}
        </ol>
      </div>
    </ExperimentFrame>
  )
}

export function GoalWidget({ current = 740, target = 1000 }: { current?: number; target?: number }) {
  const complete = current >= target
  return (
    <ExperimentFrame title="Next milestone" iconUrl={youtubeIcon} accent="lilac">
      <div className="vw-body">
        <div className="vw-meta"><span>New subscribers this month</span></div>
        <div className="vw-goal-number"><span>{number.format(current)}</span><span>/ {number.format(target)}</span></div>
        <ProgressBar value={Math.min(current, target)} max={target} label="Monthly subscriber goal" />
        <div className="vw-goal-labels"><span>{complete ? 'Goal reached' : '6 days remaining'}</span></div>
      </div>
    </ExperimentFrame>
  )
}

export function SalesWidget() {
  const [selected, setSelected] = useState<number | null>(null)
  const total = SALES_POINTS.reduce((sum, point) => sum + point.value, 0)
  const max = Math.max(...SALES_POINTS.map((point) => point.value))
  const active = selected === null ? null : SALES_POINTS[selected]
  return (
    <ExperimentFrame title="Shop this week" iconUrl={shopifyIcon} accent="blue">
      <div className="vw-body">
        <div className="vw-meta"><span>{active ? active.label : 'Total sales'}</span><span>Aug 24 - 30</span></div>
        <div className="vw-sales-heading"><div className="vw-headline">{money.format(active ? active.value : total)}</div>
          {!active && <ChangeBadge current={total} previous={8420} />}</div>
        <p className="vw-muted">{active ? 'Sales on selected day' : 'vs previous week'}</p>
        <div className="vw-bars" role="group" aria-label="Inspect daily sales">
          {SALES_POINTS.map((point, index) => <button key={point.label} type="button" aria-pressed={selected === index}
            aria-label={`${point.label}: ${money.format(point.value)}`} onClick={() => setSelected(selected === index ? null : index)}>
            <span className="vw-bar-track"><span className="vw-bar" style={{ height: `${point.value / max * 100}%` }} /></span>
            <span>{point.label.slice(0, 1)}</span>
          </button>)}
        </div>
      </div>
    </ExperimentFrame>
  )
}
