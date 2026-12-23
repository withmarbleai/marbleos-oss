import type { Meta, StoryObj } from '@storybook/react-vite'
import { type ReactNode } from 'react'
import { getTalkThemeStyle } from '../theme'
import { CUSTOM_FEED_WIDGET_SURFACE_STYLE } from './custom-feed-widget-style'
import { CloudSpendWidget, DemoMetricWidget, WebsiteActivityWidget } from './launch-demo/widgets'
import { CLOUD_SPEND, SPEND_SERIES, WEBSITE_ACTIVITY } from './launch-demo/fixtures'
import './launch-demo/launch-demo.css'
import { CustomWidgetLoading } from './custom-widget-loading'

function DemoPage({ children }: { children: ReactNode }) {
  return <main className="launch-demo" style={{ ...getTalkThemeStyle('original'), ...CUSTOM_FEED_WIDGET_SURFACE_STYLE }}>
    <div className="launch-demo-inner">
      <header className="launch-demo-heading">
        <p>Marble / Launch demo / Fictional data</p>
        <h1>Your launch, at a glance.</h1>
        <p>Are people finding it? Are they clicking download? What's it costing?</p>
      </header>
      {children}
      <footer className="launch-demo-note">Seven complete UTC days of fictional data. Download clicks are not completed downloads.
        Inspect points with the arrow keys. Click a metric or day for widget actions; answers use local demo data.</footer>
    </div>
  </main>
}

const meta = { title: 'Marble widgets/Launch demo', parameters: { layout: 'fullscreen' } } satisfies Meta
export default meta
type Story = StoryObj<typeof meta>
export const Loading: Story = { render: () => <DemoPage>
  <div className="launch-demo-board">
    <DemoMetricWidget name="Website activity" result={WEBSITE_ACTIVITY} iconUrl="/icons/web-search.png" loading />
    <DemoMetricWidget name="Cloud spend" result={CLOUD_SPEND} iconUrl="/icons/web-search.png" loading />
    <CustomWidgetLoading display="numbers" result={null} expanded fields={[
      { label: 'Pageviews', chart: null }, { label: 'Downloads', chart: null },
    ]} />
  </div>
</DemoPage> }
export const Workspace: Story = {
  render: () => <DemoPage><div className="launch-demo-board"><WebsiteActivityWidget /><CloudSpendWidget /></div></DemoPage>,
}
export const WebsiteActivity: Story = {
  render: () => <DemoPage><div className="launch-demo-isolated"><WebsiteActivityWidget /></div></DemoPage>,
}
export const CloudSpend: Story = {
  render: () => <DemoPage><div className="launch-demo-isolated" data-widget="spend"><CloudSpendWidget /></div></DemoPage>,
}

const GRID_VALUES = [
  ['Signups', '27'], ['Visitors', '840'], ['Downloads', '38'],
  ['Subscribers', '124'], ['Invites', '16'], ['Active users', '92'],
].map(([label, value]) => ({ label, value, detail: null, actions: [] }))
export const NumbersGrid: Story = { render: () => <DemoPage><div className="grid max-w-[720px] gap-10 sm:grid-cols-2">
  {[4, 6].map(count => <DemoMetricWidget key={count} name={`${count} numbers`} iconUrl="/icons/web-search.png"
    result={{ display: 'numbers-grid', updatedAt: CLOUD_SPEND.updatedAt, values: GRID_VALUES.slice(0, count) }} />)}
</div></DemoPage> }

function boundaryResult(points: CustomMetricHistory['points'], chart: 'bar' | 'line'): CustomBarChartWidgetResult | CustomLineChartsWidgetResult {
  const series = { ...SPEND_SERIES, label: chart === 'line' ? 'Pageviews' : 'Spend before credits', currency: chart === 'line' ? null : 'USD', points }
  return chart === 'bar' ? { display: 'bar-chart', updatedAt: CLOUD_SPEND.updatedAt, series }
    : { display: 'line-charts', updatedAt: CLOUD_SPEND.updatedAt, series: [series] }
}
export const BoundaryStates: Story = { render: () => <DemoPage><div className="launch-demo-boundaries launch-demo-isolated">
  <DemoMetricWidget name="Empty history" result={boundaryResult([], 'line')} iconUrl="/icons/web-search.png" />
  <DemoMetricWidget name="Zero days" result={boundaryResult(SPEND_SERIES.points.map((point) => ({ ...point, value: 0 })), 'bar')} iconUrl="/icons/web-search.png" />
  <DemoMetricWidget name="One day" result={boundaryResult(SPEND_SERIES.points.slice(0, 1), 'line')} iconUrl="/icons/web-search.png" />
  <DemoMetricWidget name="Tied maximum" result={boundaryResult(SPEND_SERIES.points.map((point) => ({ ...point, value: 10 })), 'bar')} iconUrl="/icons/web-search.png" />
  <DemoMetricWidget name="Falling trend" result={boundaryResult(SPEND_SERIES.points.map((point, index) => ({ ...point, value: 70 - index * 10 })), 'line')} iconUrl="/icons/web-search.png" />
  <DemoMetricWidget name="Starts at zero" result={boundaryResult(SPEND_SERIES.points.map((point, index) => ({ ...point, value: index * 10 })), 'line')} iconUrl="/icons/web-search.png" />
</div></DemoPage> }
