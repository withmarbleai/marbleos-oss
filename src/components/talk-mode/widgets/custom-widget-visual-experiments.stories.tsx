import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { getTalkThemeStyle } from '../theme'
import { CUSTOM_FEED_WIDGET_SURFACE_STYLE } from './custom-feed-widget-style'
import { GROWTH_SERIES, VIDEO_SAMPLES } from './experiments/visual-widget-fixtures'
import { ChoiceGroup } from './experiments/visual-widget-parts'
import { GoalWidget, GrowthWidget, MediaWidget, PerformanceWidget, RankedProductsWidget, SalesWidget } from './experiments/visual-widgets'
import './experiments/visual-widgets.css'
import { VideoEmbedStudy } from './experiments/video-embed-study'

function Workshop({ children, title = 'A little more life in the grid.', description = 'Six ways to see what matters. Explore a trend, compare performance, or find something worth watching.', embeds = false }: {
  children: ReactNode; title?: string; description?: string; embeds?: boolean
}) {
  return (
    <main className="vw-workshop" style={{ ...getTalkThemeStyle('original'), ...CUSTOM_FEED_WIDGET_SURFACE_STYLE }}>
      <header className="vw-workshop-heading">
        <p className="vw-eyebrow">Marble / widget studies / 01</p>
        <h1>{title}</h1><p>{description}</p>
      </header>
      {children}
      {embeds ? <footer className="vw-study-notes">The active player loads automatically, with autoplay off. Press the provider's Play button to watch. Changing videos or collapsing destroys the active iframe.<br />
        Loading a document is not proof of playback. Test the provider's Play control and check for errors, consent, or sign-in requirements.</footer> : <footer className="vw-study-notes">Design experiments with fictional data and existing sample photography. No accounts are queried or changes saved.<br />
        Video playback is not connected. Metric choices are in each header's display options; chart values appear on hover or keyboard focus.</footer>}
    </main>
  )
}

function VisualCollection() {
  const [width, setWidth] = useState<'wide' | 'compact' | 'single'>('wide')
  return (
    <Workshop>
      <div className="vw-toolbar">
        <ChoiceGroup label="Preview width" value={width} onChange={setWidth} options={[
          { id: 'wide', label: 'Full board' }, { id: 'compact', label: 'Compact' }, { id: 'single', label: 'Single column' },
        ]} />
        <span className="vw-prototype-label">Sample data / video poster only</span>
      </div>
      <div className="vw-board" data-width={width}>
        <div className="vw-column"><GrowthWidget /><RankedProductsWidget /></div>
        <div className="vw-column"><PerformanceWidget /><GoalWidget /></div>
        <div className="vw-column"><MediaWidget /><SalesWidget /></div>
      </div>
    </Workshop>
  )
}

function BoundaryCollection() {
  return (
    <Workshop title="The less perfect days." description="A declining trend, no comparison, an empty list, a long title, one clip, and an exceeded goal.">
      <div className="vw-board" style={{ marginTop: 30 }}>
        <div className="vw-column">
          <GrowthWidget series={[{ ...GROWTH_SERIES[0], previous: 12800,
            points: GROWTH_SERIES[0].points.map((point, index) => ({ ...point, value: 12800 - index * 42 })) }]} />
          <GrowthWidget series={[{ ...GROWTH_SERIES[0], previous: 0, points: [{ label: 'Sep 4', value: 0 }] }]} />
        </div>
        <div className="vw-column">
          <PerformanceWidget items={[]} />
          <PerformanceWidget items={[{ ...VIDEO_SAMPLES[0], title: 'How a neighborhood flower shop prepares every single order before the busiest weekend of the year', views: 48200 }]} />
          <GoalWidget current={1120} />
        </div>
        <div className="vw-column"><MediaWidget items={[VIDEO_SAMPLES[0]]} /><GrowthWidget series={[{ ...GROWTH_SERIES[0], points: [] }]} /></div>
      </div>
    </Workshop>
  )
}

const meta = {
  title: 'Marble widgets/Visual experiments',
  parameters: { layout: 'fullscreen' },
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const Collection: Story = { render: () => <VisualCollection /> }
export const NumberWithTrend: Story = {
  render: () => <Workshop title="A number with a story." description="Use the header's display options to switch metrics. Hover over the chart or focus it and use the arrow keys to inspect a measurement."><div className="vw-single"><GrowthWidget /></div></Workshop>,
}
export const VideoPerformance: Story = {
  render: () => <Workshop title="See what is resonating." description="Use the header's display options to switch the ranking from views to average viewed percentage."><div className="vw-single"><PerformanceWidget /></div></Workshop>,
}
export const VideoCarousel: Story = {
  render: () => <Workshop title="Something worth watching." description="Explore three sample posters with the arrows. Save a clip for this session. The playback treatment is visual only."><div className="vw-single"><MediaWidget /></div></Workshop>,
}
export const ProductRanking: Story = {
  render: () => <Workshop title="The shape of a good week." description="Compare product revenue with aligned bars."><div className="vw-single"><RankedProductsWidget /></div></Workshop>,
}
export const GoalProgress: Story = {
  render: () => <Workshop title="A milestone within reach." description="An explicit target, a clear sense of progress, and the distance left to go."><div className="vw-single"><GoalWidget /></div></Workshop>,
}
export const SalesOverview: Story = {
  render: () => <Workshop title="The week at a glance." description="Select a bar to inspect a day. Select it again to return to the weekly total."><div className="vw-single"><SalesWidget /></div></Workshop>,
}
export const BoundaryStates: Story = { render: () => <BoundaryCollection /> }

export const RealVideoEmbeds: Story = {
  render: () => <Workshop embeds title="Can we play it here?" description="Real YouTube and TikTok embeds. This is a technical test, separate from the poster design.">
    <div className="mx-auto mt-8 max-w-[560px]"><VideoEmbedStudy /></div>
  </Workshop>,
}

export const SummaryAndVideos: Story = {
  render: () => <Workshop title="The total, and what made it." description="Sample seven-day views. The headline sums exactly the three listed videos, not all channel views. Ranking choices change the list, while the headline stays views.">
    <div className="vw-single"><PerformanceWidget showSummary /></div>
  </Workshop>,
}
