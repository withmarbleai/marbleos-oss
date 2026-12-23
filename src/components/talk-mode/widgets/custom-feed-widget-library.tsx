import { ArrowLeft, Plus, Search, X } from 'lucide-react'
import { useState } from 'react'
import type { ToolGroup } from '../../apps-panel-model'
import { ModalLayer } from '../../modal-layer'
import {
  TALK_CUSTOM_WIDGET_TEMPLATE_CATEGORIES,
  TALK_CUSTOM_WIDGET_TEMPLATES,
  getTalkCustomWidgetTemplatesForConnection,
  searchTalkCustomWidgetTemplates,
  type TalkCustomWidgetTemplate,
  type TalkCustomWidgetTemplateCategory,
} from './custom-feed-widget-templates'
import { CUSTOM_FEED_WIDGET_SURFACE_STYLE } from './custom-feed-widget-style'
import {
  CustomWidgetRecommendationGrid,
  CustomWidgetRecommendationSidebar,
} from './custom-widget-recommendations'
import type { TalkConversationTurnState } from '../conversation-ui'
import { CustomWidgetSamplePreview } from './custom-widget-sample-preview'
import { resolveWidgetConnections, getWidgetConnectionIconUrl } from './custom-widget-connection-model'
import { WidgetConnectionControls } from './custom-widget-connections'
import type { ComposioConnectionActions } from '../use-composio-connection-actions'

type LibraryCategory = 'all' | TalkCustomWidgetTemplateCategory
export type CustomWidgetLibraryView = 'recommended' | 'browse'

function LibraryViewPicker({
  view,
  onChange,
}: {
  view: CustomWidgetLibraryView
  onChange: (view: CustomWidgetLibraryView) => void
}) {
  return (
    <div className="grid grid-cols-2 rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] p-1">
      {(['recommended', 'browse'] as const).map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onChange(item)}
          aria-pressed={view === item}
          className={`h-8 rounded-lg text-[10px] font-semibold capitalize transition ${
            view === item
              ? 'bg-[color:var(--talk-accent-soft)] text-[color:var(--talk-widget-heading-text)] ring-1 ring-inset ring-[color:var(--talk-accent-border)]'
              : 'text-[color:var(--talk-widget-secondary-text)] hover:text-[color:var(--talk-widget-heading-text)]'
          }`}
        >
          {item}
        </button>
      ))}
    </div>
  )
}

function BrowseSidebar({
  category,
  onCategoryChange,
  onCreateBlank,
}: {
  category: LibraryCategory
  onCategoryChange: (category: LibraryCategory) => void
  onCreateBlank: () => void
}) {
  return (
    <>
      <div className="px-2 pt-5">
        <h2
          id="talk-custom-widget-library-title"
          className="text-[14px] font-semibold leading-6 text-[color:var(--talk-widget-heading-text)]"
        >
          Add widgets
        </h2>
        <p className="mt-2 text-[12px] leading-5 text-[color:var(--talk-widget-secondary-text)]">
          Keep useful information visible on your board.
        </p>
      </div>

      <nav className="mt-6 space-y-1" aria-label="Widget categories">
        <button
          type="button"
          onClick={() => onCategoryChange('all')}
          aria-pressed={category === 'all'}
          className={`flex h-10 w-full items-center justify-between rounded-xl px-3 text-left text-[12px] font-semibold transition ${
            category === 'all'
              ? 'bg-[color:var(--talk-accent-soft)] text-[color:var(--talk-widget-heading-text)] ring-1 ring-inset ring-[color:var(--talk-accent-border)]'
              : 'text-[color:var(--talk-widget-secondary-text)] hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-widget-heading-text)]'
          }`}
        >
          <span className="flex items-center gap-2">
            <span
              className={`size-1.5 rounded-full ${
                category === 'all'
                  ? 'bg-[color:var(--talk-accent-button)]'
                  : 'bg-transparent'
              }`}
            />
            <span>All widgets</span>
          </span>
          <span className="text-[10px] opacity-60">
            {TALK_CUSTOM_WIDGET_TEMPLATES.length}
          </span>
        </button>
        {TALK_CUSTOM_WIDGET_TEMPLATE_CATEGORIES.map((item) => {
          const count = TALK_CUSTOM_WIDGET_TEMPLATES.filter(
            (template) => template.category === item.id,
          ).length
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onCategoryChange(item.id)}
              aria-pressed={category === item.id}
              className={`flex h-10 w-full items-center justify-between rounded-xl px-3 text-left text-[12px] font-semibold transition ${
                category === item.id
                  ? 'bg-[color:var(--talk-accent-soft)] text-[color:var(--talk-widget-heading-text)] ring-1 ring-inset ring-[color:var(--talk-accent-border)]'
                  : 'text-[color:var(--talk-widget-secondary-text)] hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-widget-heading-text)]'
              }`}
            >
              <span className="flex items-center gap-2">
                <span
                  className={`size-1.5 rounded-full ${
                    category === item.id
                      ? 'bg-[color:var(--talk-accent-button)]'
                      : 'bg-transparent'
                  }`}
                />
                <span>{item.name}</span>
              </span>
              <span className="text-[10px] opacity-60">{count}</span>
            </button>
          )
        })}
      </nav>

      <button
        type="button"
        onClick={onCreateBlank}
        className="mt-auto flex items-center gap-3 rounded-2xl border border-dashed border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-soft)] px-3 py-3 text-left transition hover:bg-[color:var(--talk-tool-button-background-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[color:var(--talk-accent-button)] text-white">
          <Plus className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block text-[11px] font-semibold text-[color:var(--talk-widget-heading-text)]">
            Make your own
          </span>
          <span className="mt-0.5 block text-[9px] leading-3 text-[color:var(--talk-widget-secondary-text)]">
            Start with a blank widget
          </span>
        </span>
      </button>
    </>
  )
}

function BrowseTemplateGrid({
  category,
  query,
  connectionId,
  availableConnections,
  onQueryChange,
  onConnectionChange,
  onSelectTemplate,
  connectionActions,
  onBrowseConnections,
}: {
  category: LibraryCategory
  query: string
  connectionId: string | null
  availableConnections: ToolGroup[]
  onQueryChange: (query: string) => void
  onConnectionChange: (connectionId: string | null) => void
  onSelectTemplate: (
    template: TalkCustomWidgetTemplate,
    connectionIds: string[],
  ) => void
  connectionActions: ComposioConnectionActions
  onBrowseConnections: () => void
}) {
  const hasQuery = query.trim().length > 0
  const searchedTemplates = searchTalkCustomWidgetTemplates(query)
  const matchingTemplates = searchedTemplates.filter((template) => {
    if (connectionId) {
      return template.connections.some((connection) => connection.id === connectionId)
    }
    return hasQuery || category === 'all' || template.category === category
  })
  const visibleTemplates =
    connectionId || hasQuery || category !== 'all'
      ? matchingTemplates
      : matchingTemplates.filter((template) => template.featured)
  const selectedSource = connectionId
    ? (TALK_CUSTOM_WIDGET_TEMPLATES.find(
        (template) => template.connections.some((connection) => connection.id === connectionId),
      )?.connections.find((connection) => connection.id === connectionId) ?? null)
    : null
  const categoryName =
    category === 'all'
      ? null
      : (TALK_CUSTOM_WIDGET_TEMPLATE_CATEGORIES.find(
          (candidate) => candidate.id === category,
        )?.name ?? null)
  const heading = selectedSource
    ? `${selectedSource.name} widgets`
    : hasQuery
      ? 'Search results'
      : categoryName
        ? `${categoryName} widgets`
        : 'Featured widgets'
  const description = selectedSource
    ? `Ways to keep useful ${selectedSource.name} information visible.`
    : hasQuery
      ? `${visibleTemplates.length} matching ${visibleTemplates.length === 1 ? 'widget' : 'widgets'}`
      : categoryName
        ? 'Every reviewed starting point in this category.'
      : 'Concrete starting points from across your tools.'

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="shrink-0 px-5 pb-4 pr-12 pt-5">
        <div className="flex min-h-10 items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {selectedSource ? (
                <button
                  type="button"
                  onClick={() => onConnectionChange(null)}
                  className="grid size-7 shrink-0 place-items-center rounded-full text-[color:var(--talk-widget-control-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
                  aria-label="Back to featured widgets"
                >
                  <ArrowLeft className="size-3.5" />
                </button>
              ) : null}
              <div className="min-w-0">
                <h2 className="truncate text-[14px] font-semibold text-[color:var(--talk-widget-heading-text)]">
                  {heading}
                </h2>
                <p className="mt-0.5 truncate text-[10px] text-[color:var(--talk-widget-secondary-text)]">
                  {description}
                </p>
              </div>
            </div>
          </div>
          <div className="flex h-9 w-[250px] shrink-0 items-center gap-2 rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] px-3 text-[color:var(--talk-widget-control-text)] focus-within:border-[color:var(--talk-accent-border)]">
            <Search className="size-3.5 shrink-0" />
            <input
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="Search widgets or sources"
              aria-label="Search widgets or sources"
              className="min-w-0 flex-1 bg-transparent text-[11px] text-[color:var(--talk-widget-heading-text)] outline-none placeholder:text-[color:var(--talk-widget-control-text)]"
            />
            {query ? (
              <button
                type="button"
                onClick={() => onQueryChange('')}
                className="grid size-5 shrink-0 place-items-center rounded-full transition hover:bg-[color:var(--talk-foreground-inner-background-hover)]"
                aria-label="Clear widget search"
              >
                <X className="size-3" />
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 [scrollbar-color:var(--talk-widget-control-text)_transparent] [scrollbar-width:thin]">
        {visibleTemplates.length > 0 ? (
          <div className="grid grid-cols-2 gap-4">
            {visibleTemplates.map((template) => {
              const resolved = resolveWidgetConnections(template.connections, availableConnections)
              const primaryConnection = resolved[0]
              const primaryIconUrl = getWidgetConnectionIconUrl(primaryConnection.connection?.iconUrl ?? primaryConnection.iconUrl)
              const sourceTemplateCount = getTalkCustomWidgetTemplatesForConnection(primaryConnection.id).length
              const showSourceCollection = category === 'all' && !connectionId && !hasQuery && sourceTemplateCount > 1
              return (
                <article
                  key={template.id}
                  className="flex min-h-[320px] flex-col rounded-[20px] border border-[color:var(--talk-foreground-inner-border)] p-4 shadow-[0_10px_26px_var(--talk-foreground-shadow)] transition hover:border-[color:var(--talk-accent-border)]"
                  style={{
                    backgroundColor:
                      'color-mix(in oklab, var(--talk-widget-background) 18%, var(--talk-input-background))',
                  }}
                  data-testid="talk-custom-widget-template"
                  data-template-id={template.id}
                >
                  <CustomWidgetSamplePreview
                    name={template.name}
                    result={template.sampleResult}
                    layout={template.layout}
                    sourceIconUrl={resolved.length === 1 ? primaryIconUrl : null}
                  />
                  <div className="mt-4 flex min-w-0 items-start gap-3">
                    <div className="flex shrink-0 flex-wrap gap-1">
                      {resolved.map((requirement) => (
                        <img key={requirement.id} src={getWidgetConnectionIconUrl(requirement.connection?.iconUrl ?? requirement.iconUrl)} alt={requirement.name} className="size-8 rounded-lg object-contain" draggable={false} />
                      ))}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[13px] font-semibold text-[color:var(--talk-widget-heading-text)]">
                        {template.name}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-[10px] leading-4 text-[color:var(--talk-widget-secondary-text)]">
                        {template.description}
                      </p>
                    </div>
                  </div>
                  <WidgetConnectionControls
                    requirements={template.connections}
                    availableConnections={availableConnections}
                    actions={connectionActions}
                    onBrowseConnections={onBrowseConnections}
                    onSelect={(connectionIds) => onSelectTemplate(template, connectionIds)}
                  />
                  {showSourceCollection ? (
                    <button type="button" onClick={() => onConnectionChange(primaryConnection.id)}
                      className="mt-2 self-start text-[10px] font-semibold text-[color:var(--talk-accent-text)] hover:underline">
                      {sourceTemplateCount - 1} more from {primaryConnection.name}
                    </button>
                  ) : null}
                </article>
              )
            })}
          </div>
        ) : (
          <div className="grid min-h-64 place-items-center px-6 text-center">
            <div>
              <p className="text-sm font-semibold text-[color:var(--talk-widget-heading-text)]">
                No matching widgets
              </p>
              <p className="mt-2 text-[11px] text-[color:var(--talk-widget-secondary-text)]">
                Try another search, category, or start with a blank widget.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export function TalkCustomFeedWidgetLibrary({
  view,
  recommendationTurns,
  recommendations,
  recommendationBusy,
  availableConnections,
  onViewChange,
  onRecommendationSubmit,
  onRecommendationStop,
  recommendationStopBusy,
  appearanceMode,
  workspaceFiles,
  onSelectRecommendation,
  onSelectTemplate,
  onCreateBlank,
  connectionActions,
  onBrowseConnections,
  onDismiss,
}: {
  view: CustomWidgetLibraryView
  recommendationTurns: TalkConversationTurnState[]
  recommendations: CustomWidgetRecommendation[]
  recommendationBusy: boolean
  availableConnections: ToolGroup[]
  onViewChange: (view: CustomWidgetLibraryView) => void
  onRecommendationSubmit: (
    message: string,
  ) => void
  onRecommendationStop: () => void
  recommendationStopBusy: boolean
  appearanceMode: AppearanceMode
  workspaceFiles: WorkspaceEntry[]
  onSelectRecommendation: (
    recommendation: CustomWidgetRecommendation,
    connectionIds: string[],
  ) => void
  onSelectTemplate: (
    template: TalkCustomWidgetTemplate,
    connectionIds: string[],
  ) => void
  onCreateBlank: () => void
  connectionActions: ComposioConnectionActions
  onBrowseConnections: () => void
  onDismiss: () => void
}) {
  const [category, setCategory] = useState<LibraryCategory>('all')
  const [browseQuery, setBrowseQuery] = useState('')
  const [browseConnectionId, setBrowseConnectionId] = useState<string | null>(
    null,
  )

  function handleCategoryChange(nextCategory: LibraryCategory) {
    setCategory(nextCategory)
    setBrowseQuery('')
    setBrowseConnectionId(null)
  }

  return (
    <ModalLayer
      onDismiss={onDismiss}
      labelledBy="talk-custom-widget-library-title"
      positionClassName="fixed"
      zIndexClassName="z-[70]"
      paddingClassName="px-8 py-10"
      panelClassName="h-[min(680px,calc(100vh-80px))] min-h-[520px] w-full max-w-[1180px] text-[color:var(--talk-foreground-text)] outline-none"
      className="!bg-[rgba(10,14,18,0.46)] !backdrop-blur-[2px]"
    >
      <div
        className="relative grid h-full grid-cols-[360px_minmax(0,1fr)] overflow-hidden rounded-[26px] border border-[color:var(--talk-widget-border)] bg-[color:var(--talk-widget-background)] shadow-[0_18px_50px_rgba(0,0,0,0.24)]"
        style={CUSTOM_FEED_WIDGET_SURFACE_STYLE}
      >
        <button
          type="button"
          onClick={onDismiss}
          className="absolute right-3 top-3 z-10 grid size-7 place-items-center rounded-full text-[color:var(--talk-widget-control-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
          aria-label="Close widget library"
        >
          <X className="size-4" />
        </button>

        <aside
          className="flex min-h-0 flex-col border-r border-[color:var(--talk-card-inner-border)] px-4 pb-5 pt-4"
          style={{
            backgroundColor:
              'color-mix(in oklab, var(--talk-widget-background) 52%, var(--talk-input-background))',
          }}
        >
          <LibraryViewPicker view={view} onChange={onViewChange} />
          {view === 'recommended' ? (
            <CustomWidgetRecommendationSidebar
              turns={recommendationTurns}
              busy={recommendationBusy}
              availableConnections={availableConnections}
              onSubmit={onRecommendationSubmit}
              onStop={onRecommendationStop}
              stopBusy={recommendationStopBusy}
              appearanceMode={appearanceMode}
              workspaceFiles={workspaceFiles}
            />
          ) : (
            <BrowseSidebar
              category={category}
              onCategoryChange={handleCategoryChange}
              onCreateBlank={onCreateBlank}
            />
          )}
        </aside>

        <section
          className="flex min-h-0 min-w-0 flex-col"
          style={{
            backgroundColor:
              'color-mix(in oklab, var(--talk-widget-background) 42%, var(--talk-input-background))',
          }}
        >
          {connectionActions.connectionError ? (
            <p role="alert" className="px-5 pt-4 text-xs text-red-400">{connectionActions.connectionError}</p>
          ) : null}
          {view === 'recommended' ? (
            <CustomWidgetRecommendationGrid
              recommendations={recommendations}
              availableConnections={availableConnections}
              busy={recommendationBusy}
              onSelect={onSelectRecommendation}
              connectionActions={connectionActions}
              onBrowseConnections={onBrowseConnections}
            />
          ) : (
            <BrowseTemplateGrid
              category={category}
              query={browseQuery}
              connectionId={browseConnectionId}
              availableConnections={availableConnections}
              onQueryChange={setBrowseQuery}
              onConnectionChange={setBrowseConnectionId}
              onSelectTemplate={onSelectTemplate}
              connectionActions={connectionActions}
              onBrowseConnections={onBrowseConnections}
            />
          )}
        </section>
      </div>
    </ModalLayer>
  )
}
