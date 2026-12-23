import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { getCuratedApifyApp } from '../../../lib/curated-apify-apps'
import { getTalkThemeStyle } from '../theme'
import { TalkCustomFeedWidget } from './custom-feed-widget'
import { CUSTOM_FEED_WIDGET_SURFACE_STYLE } from './custom-feed-widget-style'
import {
  TALK_CUSTOM_WIDGET_TEMPLATES,
  type TalkCustomWidgetTemplate,
} from './custom-feed-widget-templates'
import { getCustomWidgetLayoutOptions, getDefaultCustomWidgetLayout } from './custom-widget-layouts'
import { DAILY_SPEND_METRIC } from './experiments/daily-chart-fixture'
import { CustomWidgetSamplePreview } from './custom-widget-sample-preview'

const DISPLAY_OPTIONS: Array<{
  id: 'all' | CustomWidgetDisplay
  label: string
}> = [
  { id: 'all', label: 'All types' },
  { id: 'feed', label: 'Feed' },
  { id: 'numbers', label: 'Numbers' },
  { id: 'numbers-grid', label: 'Numbers grid' },
  { id: 'bar-chart', label: 'Bar chart' },
  { id: 'line-charts', label: 'Line charts' },
  { id: 'calendar', label: 'Calendar' },
]

const DISPLAY_ORDER: CustomWidgetDisplay[] = [
  'feed',
  'numbers',
  'numbers-grid',
  'bar-chart',
  'line-charts',
  'calendar',
]

const SOURCE_OPTIONS = Array.from(
  new Map(
    TALK_CUSTOM_WIDGET_TEMPLATES.flatMap((template) =>
      template.connections.map((connection) => [connection.id, connection] as const),
    ),
  ).values(),
).sort((left, right) => left.name.localeCompare(right.name))

const WIDGET_STORY_STYLE = {
  ...getTalkThemeStyle('original'),
  ...CUSTOM_FEED_WIDGET_SURFACE_STYLE,
}

type FeedStoryFixture = {
  id: string
  name: string
  connection: {
    id: string
    name: string
    iconUrl: string
    color: string
  }
  result: CustomWidgetResult
}

const redditFeedTemplate = TALK_CUSTOM_WIDGET_TEMPLATES.find(
  (template) => template.id === 'reddit-discussions',
)

if (
  !redditFeedTemplate ||
  redditFeedTemplate.sampleResult.display !== 'feed'
) {
  throw new Error(
    'The Reddit Feed story requires the reddit-discussions Feed template.',
  )
}

const REDDIT_FEED_TEMPLATE = redditFeedTemplate
const REDDIT_FEED_SAMPLE_RESULT = redditFeedTemplate.sampleResult
const redditApp = getCuratedApifyApp('reddit')
const instagramApp = getCuratedApifyApp('instagram-scraper')
const tiktokApp = getCuratedApifyApp('tiktok-scraper')

const FEED_STORY_FIXTURES: FeedStoryFixture[] = [
  {
    id: 'reddit',
    name: REDDIT_FEED_TEMPLATE.name,
    connection: {
      id: REDDIT_FEED_TEMPLATE.connections[0].id,
      name: REDDIT_FEED_TEMPLATE.connections[0].name,
      iconUrl: REDDIT_FEED_TEMPLATE.connections[0].iconUrl,
      color: redditApp.color,
    },
    result: {
      ...REDDIT_FEED_SAMPLE_RESULT,
      updatedAt: new Date().toISOString(),
      items: [
        ...REDDIT_FEED_SAMPLE_RESULT.items,
        {
          source: 'r/Entrepreneur',
          title: 'Which repetitive business task did you automate first?',
          summary:
            'Owners share small automations that removed work from their weekly routines.',
          url: null,
          publishedAt: null,
          metrics: [
            { kind: 'score', label: 'Upvotes', value: 89 },
            { kind: 'comments', label: 'Comments', value: 24 },
          ],
          actions: [
            'Summarize automations',
            'Group ideas by business function',
          ],
        },
      ],
    },
  },
  {
    id: 'instagram',
    name: 'Instagram reels',
    connection: {
      id: instagramApp.groupId,
      name: instagramApp.groupName,
      iconUrl: instagramApp.iconPath,
      color: instagramApp.color,
    },
    result: {
      display: 'feed',
      updatedAt: new Date().toISOString(),
      items: [
        {
          source: '@studioform',
          title: 'Three mobility drills for desk workers',
          summary: 'A concise routine built around hips, shoulders, and posture.',
          url: null,
          publishedAt: null,
          metrics: [
            { kind: 'views', label: 'Views', value: 48200 },
            { kind: 'likes', label: 'Likes', value: 3100 },
          ],
          actions: ['Summarize the routine', 'Save the exercises'],
        },
        {
          source: '@northstarcoffee',
          title: 'Behind the scenes of a busy Saturday',
          summary: 'A fast tour from opening prep through the afternoon rush.',
          url: null,
          publishedAt: null,
          metrics: [
            { kind: 'views', label: 'Views', value: 31700 },
            { kind: 'comments', label: 'Comments', value: 146 },
          ],
          actions: ['Identify the hook', 'Summarize audience reactions'],
        },
        {
          source: '@fieldnotesdesign',
          title: 'One room, three lighting moods',
          summary: 'The same interior shown with morning, task, and evening light.',
          url: null,
          publishedAt: null,
          metrics: [
            { kind: 'views', label: 'Views', value: 76400 },
            { kind: 'likes', label: 'Likes', value: 5900 },
          ],
          actions: ['Compare the lighting', 'List the design choices'],
        },
      ],
    },
  },
  {
    id: 'tiktok',
    name: 'TikTok trend watch',
    connection: {
      id: tiktokApp.groupId,
      name: tiktokApp.groupName,
      iconUrl: tiktokApp.iconPath,
      color: tiktokApp.color,
    },
    result: {
      display: 'feed',
      updatedAt: new Date().toISOString(),
      items: [
        {
          source: '@workflowswithmaya',
          title: 'The five-minute Friday reset',
          summary: 'A quick checklist for closing the week without loose ends.',
          url: null,
          publishedAt: null,
          metrics: [
            { kind: 'views', label: 'Views', value: 184000 },
            { kind: 'likes', label: 'Likes', value: 12600 },
          ],
          actions: ['Extract the checklist', 'Explain why the hook works'],
        },
        {
          source: '@smallbatchstudio',
          title: 'Packing twenty orders in under an hour',
          summary: 'A small shop shows the stations and shortcuts behind its process.',
          url: null,
          publishedAt: null,
          metrics: [
            { kind: 'views', label: 'Views', value: 92300 },
            { kind: 'comments', label: 'Comments', value: 418 },
          ],
          actions: ['Summarize the process', 'List reusable shortcuts'],
        },
        {
          source: '@betterbriefs',
          title: 'Turn a vague request into a useful brief',
          summary: 'Four questions that clarify the goal before work begins.',
          url: null,
          publishedAt: null,
          metrics: [
            { kind: 'views', label: 'Views', value: 67300 },
            { kind: 'likes', label: 'Likes', value: 4800 },
          ],
          actions: ['Extract the questions', 'Create a brief template'],
        },
      ],
    },
  },
]

function getStoryIconUrl(iconUrl: string) {
  if (/^https?:\/\//.test(iconUrl)) {
    return iconUrl
  }
  return `${import.meta.env.BASE_URL}${iconUrl.replace(/^\//, '')}`
}

function WidgetStorySurface({ children }: { children: ReactNode }) {
  return (
    <main
      className="min-h-screen px-7 py-8 text-[color:var(--talk-foreground-text)]"
      style={WIDGET_STORY_STYLE}
    >
      {children}
    </main>
  )
}

function FilterButton({
  active,
  children,
  onClick,
}: {
  active: boolean
  children: ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`h-8 rounded-full border px-3 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] ${
        active
          ? 'border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-button)] text-white'
          : 'border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] text-[color:var(--talk-widget-secondary-text)] hover:border-[color:var(--talk-accent-border)] hover:text-[color:var(--talk-widget-heading-text)]'
      }`}
    >
      {children}
    </button>
  )
}

function TemplateCard({ template }: { template: TalkCustomWidgetTemplate }) {
  return (
    <article className="min-w-0 rounded-[22px] border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] p-4 shadow-[0_14px_36px_var(--talk-foreground-shadow)]">
      <CustomWidgetSamplePreview
        name={template.name}
        result={template.sampleResult}
        layout={template.layout}
        sourceIconUrl={getStoryIconUrl(template.connections[0].iconUrl)}
      />
      <div className="mt-3 flex min-w-0 items-start justify-between gap-3 px-1">
        <div className="min-w-0">
          <p className="truncate text-[12px] font-semibold text-[color:var(--talk-widget-heading-text)]">
            {template.name}
          </p>
          <p className="mt-0.5 truncate text-[10px] text-[color:var(--talk-widget-secondary-text)]">
            {template.id}
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-[color:var(--talk-foreground-inner-border)] px-2 py-1 text-[9px] font-semibold text-[color:var(--talk-widget-control-text)]">
          {template.layout}
        </span>
      </div>
    </article>
  )
}

function TemplateGrid({
  templates,
}: {
  templates: TalkCustomWidgetTemplate[]
}) {
  return (
    <div
      className="grid gap-5"
      style={{
        gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))',
      }}
    >
      {templates.map((template) => (
        <TemplateCard key={template.id} template={template} />
      ))}
    </div>
  )
}

function CatalogGallery() {
  const [sourceId, setSourceId] = useState<string>('all')
  const [display, setDisplay] = useState<'all' | CustomWidgetDisplay>('all')
  const visibleSources = SOURCE_OPTIONS.flatMap((source) => {
    if (sourceId !== 'all' && source.id !== sourceId) {
      return []
    }
    const templates = TALK_CUSTOM_WIDGET_TEMPLATES.filter(
      (template) =>
        template.connections.some((connection) => connection.id === source.id) &&
        (display === 'all' || template.display === display),
    )
    return templates.length > 0 ? [{ ...source, templates }] : []
  })

  return (
    <WidgetStorySurface>
      <header className="mx-auto max-w-[1500px]">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[color:var(--talk-widget-control-text)]">
          MarbleOS widget workshop
        </p>
        <h1 className="mt-2 font-serif text-[32px] text-[color:var(--talk-widget-heading-text)]">
          Template catalog
        </h1>
        <p className="mt-2 max-w-2xl text-[13px] leading-5 text-[color:var(--talk-widget-secondary-text)]">
          Every card uses the current template sample, selected layout, and
          shared widget renderer. Edit the product component and this view
          updates with it.
        </p>
        <div className="mt-6 space-y-3 rounded-2xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-14 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--talk-widget-control-text)]">
              Source
            </span>
            <FilterButton
              active={sourceId === 'all'}
              onClick={() => setSourceId('all')}
            >
              All sources
            </FilterButton>
            {SOURCE_OPTIONS.map((source) => (
              <FilterButton
                key={source.id}
                active={sourceId === source.id}
                onClick={() => setSourceId(source.id)}
              >
                {source.name}
              </FilterButton>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-14 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--talk-widget-control-text)]">
              Type
            </span>
            {DISPLAY_OPTIONS.map((option) => (
              <FilterButton
                key={option.id}
                active={display === option.id}
                onClick={() => setDisplay(option.id)}
              >
                {option.label}
              </FilterButton>
            ))}
          </div>
        </div>
      </header>

      <div className="mx-auto mt-9 max-w-[1500px] space-y-10">
        {visibleSources.map((source) => (
          <section key={source.id}>
            <div className="mb-4 flex items-center gap-3">
              <img
                src={getStoryIconUrl(source.iconUrl)}
                alt=""
                className="size-8 rounded-lg object-contain"
              />
              <div>
                <h2 className="text-[17px] font-semibold text-[color:var(--talk-widget-heading-text)]">
                  {source.name}
                </h2>
                <p className="text-[10px] text-[color:var(--talk-widget-secondary-text)]">
                  {source.templates.length}{' '}
                  {source.templates.length === 1 ? 'template' : 'templates'}
                </p>
              </div>
            </div>
            <TemplateGrid templates={source.templates} />
          </section>
        ))}
        {visibleSources.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[color:var(--talk-foreground-inner-border)] px-6 py-16 text-center text-[13px] text-[color:var(--talk-widget-secondary-text)]">
            No templates match these filters.
          </div>
        ) : null}
      </div>
    </WidgetStorySurface>
  )
}

function LayoutComparisonGallery() {
  const examples = DISPLAY_ORDER.flatMap((display) => {
    const template = TALK_CUSTOM_WIDGET_TEMPLATES.find(
      (candidate) => candidate.display === display,
    )
    return template ? [{ display, template }] : []
  })

  return (
    <WidgetStorySurface>
      <header className="mx-auto max-w-[1500px]">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[color:var(--talk-widget-control-text)]">
          MarbleOS widget workshop
        </p>
        <h1 className="mt-2 font-serif text-[32px] text-[color:var(--talk-widget-heading-text)]">
          Layout comparison
        </h1>
        <p className="mt-2 max-w-2xl text-[13px] leading-5 text-[color:var(--talk-widget-secondary-text)]">
          One representative result is rendered through every compatible
          layout. New registered layouts appear here automatically.
        </p>
      </header>

      <div className="mx-auto mt-9 max-w-[1500px] space-y-10">
        {examples.map(({ display, template }) => {
          const layouts = getCustomWidgetLayoutOptions(display)
          return (
            <section key={display}>
              <div className="mb-4">
                <h2 className="text-[17px] font-semibold capitalize text-[color:var(--talk-widget-heading-text)]">
                  {display}
                </h2>
                <p className="mt-0.5 text-[10px] text-[color:var(--talk-widget-secondary-text)]">
                  Using example data from {template.name}
                </p>
              </div>
              <div
                className="grid gap-5"
                style={{
                  gridTemplateColumns:
                    'repeat(auto-fill, minmax(min(100%, 320px), 1fr))',
                }}
              >
                {layouts.map((layout) => (
                  <article
                    key={layout.id}
                    className="min-w-0 rounded-[22px] border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] p-4 shadow-[0_14px_36px_var(--talk-foreground-shadow)]"
                  >
                    <CustomWidgetSamplePreview
                      name={template.name}
                      result={template.sampleResult}
                      layout={layout.id}
                      sourceIconUrl={getStoryIconUrl(
                        template.connections[0].iconUrl,
                      )}
                    />
                    <p className="mt-3 px-1 text-[11px] font-semibold text-[color:var(--talk-widget-heading-text)]">
                      {layout.label}
                    </p>
                    <p className="mt-0.5 px-1 text-[9px] text-[color:var(--talk-widget-secondary-text)]">
                      {layout.id}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </WidgetStorySurface>
  )
}

function FeedStateCard({ fixture }: { fixture: FeedStoryFixture }) {
  const [expanded, setExpanded] = useState(true)
  const [minimized, setMinimized] = useState(false)
  const primaryConnection = {
    ...fixture.connection,
    iconUrl: getStoryIconUrl(fixture.connection.iconUrl),
    tools: [],
  }
  const config: CustomFeedWidgetConfig = {
    id: `storybook-${fixture.id}-feed`,
    templateId: null,
    name: fixture.name,
    instructions: '',
    connectionIds: [fixture.connection.id],
    display: fixture.result.display,
    layout: getDefaultCustomWidgetLayout(fixture.result.display),
  }

  return (
    <TalkCustomFeedWidget
      config={config}
      result={fixture.result}
      primaryConnection={primaryConnection}
      minimized={minimized}
      expanded={expanded}
      preview={false}
      loading={false}
      error=""
      disabled={false}
      listToggleDisabled={false}
      dragging={false}
      onRefresh={() => undefined}
      onEdit={() => undefined}
      onToggleExpanded={() => setExpanded((current) => !current)}
      onToggleMinimized={() => setMinimized((current) => !current)}
      onRemove={() => undefined}
      onOpenUrl={() => undefined}
      onActivate={() => undefined}
      onAsk={async (selections, question) => `Storybook only. No connection queried.\n\nQuestion: ${question}\n\nSelected context: ${JSON.stringify(selections)}`}
      onContinueAsTask={async () => ''}
      onPointerDown={() => undefined}
    />
  )
}

function FeedStatesGallery() {
  return (
    <WidgetStorySurface>
      <header className="mx-auto max-w-[1500px]">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[color:var(--talk-widget-control-text)]">
          MarbleOS widget workshop
        </p>
        <h1 className="mt-2 font-serif text-[32px] text-[color:var(--talk-widget-heading-text)]">
          Feed states
        </h1>
        <p className="mt-2 max-w-2xl text-[13px] leading-5 text-[color:var(--talk-widget-secondary-text)]">
          These Storybook-only Reddit, Instagram, and TikTok fixtures use the
          real board widget with three posts each. Use each header chevron to
          compare the expanded and collapsed Feed presentations.
        </p>
      </header>

      <div
        className="mx-auto mt-9 grid max-w-[1500px] gap-6"
        style={{
          gridTemplateColumns:
            'repeat(auto-fill, minmax(min(100%, 360px), 1fr))',
        }}
      >
        {FEED_STORY_FIXTURES.map((fixture) => (
          <div key={fixture.id} className="min-w-0">
            <FeedStateCard fixture={fixture} />
          </div>
        ))}
      </div>
    </WidgetStorySurface>
  )
}

const meta = {
  title: 'Marble widgets',
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Catalog: Story = {
  render: () => <CatalogGallery />,
}

export const LayoutComparison: Story = {
  name: 'Layout comparison',
  render: () => <LayoutComparisonGallery />,
}

export const FeedStates: Story = {
  name: 'Feed states',
  render: () => <FeedStatesGallery />,
}

export const DailyBars: Story = {
  name: 'Daily bars',
  render: () => <WidgetStorySurface>
    <h1 className="text-3xl text-[color:var(--talk-widget-heading-text)]">Daily spend</h1>
    <p className="my-5 max-w-2xl text-sm text-[color:var(--talk-widget-secondary-text)]">
      Sample data in the real board renderer. Click a bar for quick actions,
      or use pointer mode to select days together. The brightest bar is the
      highest value, not an anomaly warning. Questions echo their context locally.
    </p>
    <div className="grid max-w-[1400px] items-start gap-x-6 gap-y-32" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))' }}>
      {[DAILY_SPEND_METRIC.history.points,
        DAILY_SPEND_METRIC.history.points.map((point) => ({ ...point, value: 0 })),
        [],
      ].map((points, index) => <FeedStateCard key={index} fixture={{
        id: `daily-bars-${index}`, name: ['Cloud spend', 'Zero spend', 'No history'][index],
        result: { display: 'bar-chart', updatedAt: '2026-09-05T12:00:00.000Z', series: {
          label: DAILY_SPEND_METRIC.label, actions: DAILY_SPEND_METRIC.actions,
          periodLabel: DAILY_SPEND_METRIC.history.periodLabel, currency: DAILY_SPEND_METRIC.history.currency, points,
        } },
        connection: { id: 'storybook-spend', name: 'Sample connection', iconUrl: '/icons/web-search.png', color: '#b5d9f4' },
      }} />)}
    </div>
  </WidgetStorySurface>,
}
