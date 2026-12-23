import { IntegrationConnectionButtons } from './integration-connection-buttons'
import {
  ArrowLeft,
  ChevronDown,
  LoaderCircle,
  Plus,
  Search,
} from 'lucide-react'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  COMPOSIO_TOOLKIT_CATEGORIES,
  COMPOSIO_TOOLKIT_TOTAL_COUNT,
  selectStaticCatalogIntegrations,
} from './integration-picker-model'
import { STATIC_COMPOSIO_CATEGORY_CATALOG } from './composio-static-catalog'
import { TALK_CARD_FOREGROUND_STYLE } from './theme'
import type { ComposioConnectionActions } from './use-composio-connection-actions'
import { CustomMcpPanel } from './custom-mcp-panel'

const CATALOG_SEARCH_MAX_LENGTH = 120
const STATIC_CATALOG_PAGE_SIZE = 50
const APIFY_CATEGORY_ID = 'scraping-apify'

type IntegrationPickerProps = {
  open: boolean
  apifyConfigured: boolean
  connections: ComposioIntegration[]
  mcpServers: CodexMcpServerSummary[]
  mcpServerStatuses: CodexMcpServerStatus[]
  mcpLoading: boolean
  mcpBusyAction: string | null
  mcpError: string
  mcpOauthLoginSetup: {
    name: string
    authorizationUrl: string
  } | null
  customMcpOpen: boolean
  connectedApifyActors: ConnectedApifyActor[]
  connectionActions: ComposioConnectionActions
  onConnectApifyStoreActor: (actor: ApifyStoreActor) => Promise<void>
  onDisconnectApifyStoreActor: (actorId: string) => Promise<void>
  onRefreshMcpServers: () => Promise<void>
  onAddCustomMcpServer: (input: AddCodexMcpServerInput) => Promise<boolean>
  onLoginMcpServer: (name: string) => Promise<boolean>
  onCancelMcpServerLogin: (
    name: string,
    removeServer: boolean,
  ) => Promise<boolean>
  onRemoveMcpServer: (name: string) => Promise<boolean>
  onCustomMcpOpenChange: (open: boolean) => void
  onBack: () => void
}

function connectionStatusLabel(status: ComposioConnectionStatus) {
  if (status === 'connected') {
    return 'Connected'
  }
  if (status === 'connecting') {
    return 'Connecting'
  }
  if (status === 'expired') {
    return 'Connection expired'
  }
  return 'Not connected'
}

export function IntegrationPicker({
  open,
  apifyConfigured,
  connections,
  mcpServers,
  mcpServerStatuses,
  mcpLoading,
  mcpBusyAction,
  mcpError,
  mcpOauthLoginSetup,
  customMcpOpen,
  connectionActions,
  connectedApifyActors,
  onConnectApifyStoreActor,
  onDisconnectApifyStoreActor,
  onRefreshMcpServers,
  onAddCustomMcpServer,
  onLoginMcpServer,
  onCancelMcpServerLogin,
  onRemoveMcpServer,
  onCustomMcpOpenChange,
  onBack,
}: IntegrationPickerProps) {
  const { connectionError } = connectionActions
  const [searchText, setSearchText] = useState('')
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null,
  )
  const [sortBy, setSortBy] =
    useState<'usage' | 'alphabetically'>('usage')
  const [visibleCatalogCount, setVisibleCatalogCount] = useState(
    STATIC_CATALOG_PAGE_SIZE,
  )
  const [apifyActors, setApifyActors] = useState<ApifyStoreActor[]>([])
  const [apifyLoading, setApifyLoading] = useState(false)
  const [apifyBusyActorId, setApifyBusyActorId] = useState<string | null>(null)
  const [apifyError, setApifyError] = useState('')
  const catalogScrollAreaRef = useRef<HTMLDivElement>(null)
  const openRef = useRef(open)
  openRef.current = open

  useEffect(() => {
    if (!open) {
      onCustomMcpOpenChange(false)
    }
  }, [onCustomMcpOpenChange, open])

  useEffect(() => {
    if (!open) {
      setSearchText('')
      setSelectedCategoryId(null)
      setSortBy('usage')
      setVisibleCatalogCount(STATIC_CATALOG_PAGE_SIZE)
      setApifyActors([])
      setApifyLoading(false)
      setApifyBusyActorId(null)
      setApifyError('')
    }
  }, [open])

  const connectionByToolkitSlug = useMemo(
    () =>
      new Map(
        connections.map((integration) => [
          integration.toolkitSlug,
          integration,
        ]),
      ),
    [connections],
  )

  const staticCatalogIntegrations = useMemo(
    () =>
      selectStaticCatalogIntegrations(
        STATIC_COMPOSIO_CATEGORY_CATALOG,
        selectedCategoryId === APIFY_CATEGORY_ID ? null : selectedCategoryId,
        searchText,
        sortBy,
      ),
    [searchText, selectedCategoryId, sortBy],
  )

  const visibleCatalogIntegrations = useMemo(
    () => staticCatalogIntegrations.slice(0, visibleCatalogCount),
    [staticCatalogIntegrations, visibleCatalogCount],
  )

  const browseIntegrations = useMemo(
    () =>
      visibleCatalogIntegrations.map<ComposioIntegration>(
        (integration) =>
          connectionByToolkitSlug.get(integration.toolkitSlug) ?? {
            ...integration,
            connectionStatus: 'not_connected',
          },
      ),
    [connectionByToolkitSlug, visibleCatalogIntegrations],
  )

  const connectedApifyActorIds = useMemo(
    () => new Set(connectedApifyActors.map((actor) => actor.actorId)),
    [connectedApifyActors],
  )
  const visibleApifyActors = useMemo(
    () =>
      sortBy === 'alphabetically'
        ? apifyActors.toSorted((left, right) => left.title.localeCompare(right.title))
        : apifyActors,
    [apifyActors, sortBy],
  )

  async function searchApifyActors(search = searchText) {
    setApifyLoading(true)
    setApifyError('')
    try {
      const result = await window.marble.searchApifyStore(search)
      if (openRef.current) {
        setApifyActors(result.actors)
      }
    } catch (searchError) {
      if (openRef.current) {
        setApifyError(
          searchError instanceof Error
            ? searchError.message
            : 'Marble could not search Apify Store.',
        )
      }
    } finally {
      if (openRef.current) {
        setApifyLoading(false)
      }
    }
  }

  async function handleApifyConnection(actor: ApifyStoreActor) {
    setApifyBusyActorId(actor.actorId)
    setApifyError('')
    try {
      if (connectedApifyActorIds.has(actor.actorId)) {
        await onDisconnectApifyStoreActor(actor.actorId)
      } else {
        await onConnectApifyStoreActor(actor)
      }
    } catch (connectionError) {
      setApifyError(
        connectionError instanceof Error
          ? connectionError.message
          : 'Marble could not update this Apify Actor.',
      )
    } finally {
      if (openRef.current) {
        setApifyBusyActorId(null)
      }
    }
  }

  function handleCatalogScroll(event: React.UIEvent<HTMLDivElement>) {
    const scrollArea = event.currentTarget
    const distanceFromBottom =
      scrollArea.scrollHeight - scrollArea.scrollTop - scrollArea.clientHeight

    if (distanceFromBottom > 240) {
      return
    }

    setVisibleCatalogCount((current) =>
      Math.min(
        current + STATIC_CATALOG_PAGE_SIZE,
        staticCatalogIntegrations.length,
      ),
    )
  }

  function resetCatalogResults() {
    setVisibleCatalogCount(STATIC_CATALOG_PAGE_SIZE)
    if (catalogScrollAreaRef.current) {
      catalogScrollAreaRef.current.scrollTop = 0
    }
  }

  function handleSelectCategory(categoryId: string | null) {
    setSelectedCategoryId(categoryId)
    setSearchText('')
    resetCatalogResults()
    if (categoryId === APIFY_CATEGORY_ID && apifyConfigured) {
      void searchApifyActors('')
    }
  }

  function renderApifyActorCard(actor: ApifyStoreActor) {
    const connected = connectedApifyActorIds.has(actor.actorId)
    const busy = apifyBusyActorId === actor.actorId
    return (
      <div
        key={actor.actorId}
        className="flex min-h-[156px] min-w-0 flex-col rounded-[18px] border border-[color:var(--talk-integration-card-border)] bg-[color:var(--talk-integration-card-background)] p-4 transition hover:border-[color:var(--talk-accent-border)] hover:bg-[color:var(--talk-integration-card-background-hover)]"
      >
        <div className="flex min-w-0 items-center gap-3">
          {actor.pictureUrl ? (
            <img
              src={actor.pictureUrl}
              alt=""
              className="size-9 shrink-0 rounded-xl bg-white object-contain p-1.5"
            />
          ) : (
            <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-[color:var(--talk-foreground-inner-background)]">
              <Search className="size-4" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[color:var(--talk-foreground-text)]">
              {actor.title}
            </p>
            <p className="mt-0.5 truncate text-[10px] font-medium text-[color:var(--talk-widget-control-text)]">
              {connected ? (apifyConfigured ? 'Connected' : 'Saved, token required') : actor.actorId}
            </p>
          </div>
        </div>
        <p className="mt-3 line-clamp-2 text-xs leading-5 text-[color:var(--talk-widget-control-text)]">
          {actor.description || actor.actorId}
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleApifyConnection(actor)}
          className={`ml-auto mt-auto min-w-[84px] rounded-full border px-3 py-1.5 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-55 ${
            connected
              ? 'talk-integration-disconnect-button'
              : 'border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-button)] text-white hover:bg-[color:var(--talk-accent-button-hover)]'
          }`}
        >
          {busy ? (
            <LoaderCircle className="mx-auto size-3.5 animate-spin" />
          ) : connected ? (
            'Disconnect'
          ) : (
            'Connect'
          )}
        </button>
      </div>
    )
  }

  function renderIntegrationCard(integration: ComposioIntegration) {
    const connecting = integration.connectionStatus === 'connecting'
    return (
      <div
        key={integration.toolkitSlug}
        className={`flex min-h-[156px] min-w-0 flex-col rounded-[18px] border border-[color:var(--talk-integration-card-border)] bg-[color:var(--talk-integration-card-background)] p-4 transition hover:border-[color:var(--talk-accent-border)] hover:bg-[color:var(--talk-integration-card-background-hover)] ${
          connecting ? 'talk-integration-connecting-card' : ''
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <img
            src={integration.logoUrl}
            alt=""
            className="size-9 shrink-0 rounded-xl bg-white object-contain p-1.5"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[color:var(--talk-foreground-text)]">
              {integration.name}
            </p>
            <p className="mt-0.5 text-[10px] font-medium text-[color:var(--talk-widget-control-text)]">
              {connecting ? (
                <span className="talk-integration-connecting-label">
                  Connecting<span>.</span>
                  <span className="talk-integration-connecting-dot-two">.</span>
                  <span className="talk-integration-connecting-dot-three">.</span>
                </span>
              ) : (
                connectionStatusLabel(integration.connectionStatus)
              )}
            </p>
          </div>
        </div>
        <p className="mt-3 line-clamp-2 text-xs leading-5 text-[color:var(--talk-widget-control-text)]">
          {integration.description}
        </p>
        <div className="mt-auto flex items-center gap-2 pt-3">
          <div className="ml-auto">
            <IntegrationConnectionButtons integration={integration} actions={connectionActions} />
          </div>
        </div>
      </div>
    )
  }

  if (!open) {
    return null
  }

  if (customMcpOpen) {
    return (
      <CustomMcpPanel
        servers={mcpServers}
        statuses={mcpServerStatuses}
        loading={mcpLoading}
        busyAction={mcpBusyAction}
        error={mcpError}
        oauthLoginSetup={mcpOauthLoginSetup}
        onRefresh={onRefreshMcpServers}
        onAdd={onAddCustomMcpServer}
        onLogin={onLoginMcpServer}
        onCancelLogin={onCancelMcpServerLogin}
        onRemove={onRemoveMcpServer}
        onBack={() => onCustomMcpOpenChange(false)}
      />
    )
  }

  const browsingApify = selectedCategoryId === APIFY_CATEGORY_ID
  const error = browsingApify ? apifyError : connectionError
  const noResults = browsingApify
    ? !apifyLoading && visibleApifyActors.length === 0
    : staticCatalogIntegrations.length === 0
  const hasMoreCatalogIntegrations =
    !browsingApify && visibleCatalogCount < staticCatalogIntegrations.length

  const selectedCategory = browsingApify
    ? { name: 'Scraping (Apify)' }
    : selectedCategoryId
    ? COMPOSIO_TOOLKIT_CATEGORIES.find(
        (category) => category.id === selectedCategoryId,
      ) ?? null
    : null

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      style={TALK_CARD_FOREGROUND_STYLE}
    >
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[color:var(--talk-foreground-inner-border)] px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="grid size-8 shrink-0 place-items-center rounded-full bg-[color:var(--talk-foreground-inner-background)] text-[color:var(--talk-foreground-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-border)]"
            aria-label="Back to customize tools"
            title="Back to customize tools"
          >
            <ArrowLeft className="size-4 stroke-[2.25]" />
          </button>
          <div className="min-w-0">
            <h2
              id="integration-picker-title"
              className="truncate text-sm font-semibold uppercase tracking-[0.18em] text-[color:var(--talk-widget-heading-text)]"
            >
              Browse tools
            </h2>
            <p className="mt-1 truncate text-xs text-[color:var(--talk-widget-control-text)]">
              Connect apps to make them available in Tools.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onCustomMcpOpenChange(true)}
          className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-button)] px-3.5 py-2 text-xs font-semibold text-white transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-border)]"
        >
          <Plus className="size-3.5" />
          Custom MCP
        </button>
      </header>

        <div className="flex min-h-0 flex-1">
          <aside className="talk-tools-scroll-area w-[248px] shrink-0 overflow-y-auto border-r border-[color:var(--talk-foreground-inner-border)] px-3 py-5">
            <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[color:var(--talk-widget-control-text)]">
              Categories
            </p>
            <button
              type="button"
              onClick={() => handleSelectCategory(null)}
              className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-[11px] font-medium transition ${
                selectedCategoryId === null
                  ? 'bg-[color:var(--talk-foreground-inner-background-hover)] text-[color:var(--talk-foreground-text)]'
                  : 'text-[color:var(--talk-widget-heading-text)] hover:bg-[color:var(--talk-foreground-inner-background-hover)]'
              }`}
            >
              <span className="truncate">All tools</span>
              <span className="shrink-0 text-[10px] text-[color:var(--talk-widget-control-text)] opacity-55">
                {COMPOSIO_TOOLKIT_TOTAL_COUNT}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectCategory(APIFY_CATEGORY_ID)}
              className={`mt-0.5 flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-[11px] font-medium transition ${
                browsingApify
                  ? 'bg-[color:var(--talk-foreground-inner-background-hover)] text-[color:var(--talk-foreground-text)]'
                  : 'text-[color:var(--talk-widget-heading-text)] hover:bg-[color:var(--talk-foreground-inner-background-hover)]'
              }`}
            >
              <span className="truncate">Scraping (Apify)</span>
            </button>
            {COMPOSIO_TOOLKIT_CATEGORIES.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => handleSelectCategory(category.id)}
                title={category.name}
                className={`mt-0.5 flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-[11px] font-medium transition ${
                  selectedCategoryId === category.id
                    ? 'bg-[color:var(--talk-foreground-inner-background-hover)] text-[color:var(--talk-foreground-text)]'
                    : 'text-[color:var(--talk-widget-heading-text)] hover:bg-[color:var(--talk-foreground-inner-background-hover)]'
                }`}
              >
                <span className="truncate">{category.name}</span>
                <span className="shrink-0 text-[10px] text-[color:var(--talk-widget-control-text)] opacity-55">
                  {category.count}
                </span>
              </button>
            ))}
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="shrink-0 border-b border-[color:var(--talk-foreground-inner-border)] px-5 py-4">
              <form
                className="flex gap-3"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (browsingApify && apifyConfigured) {
                    void searchApifyActors()
                  }
                }}
              >
                <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] px-3 text-[color:var(--talk-widget-control-text)] focus-within:border-[color:var(--talk-accent-border)]">
                  <Search className="size-4 shrink-0" />
                  <span className="sr-only">Search tools</span>
                  <input
                    value={searchText}
                    disabled={browsingApify && !apifyConfigured}
                    onChange={(event) => {
                      setSearchText(event.target.value)
                      if (!browsingApify) {
                        resetCatalogResults()
                      }
                    }}
                    maxLength={CATALOG_SEARCH_MAX_LENGTH}
                    placeholder="Search tools"
                    className="h-10 min-w-0 flex-1 bg-transparent text-sm text-[color:var(--talk-foreground-text)] outline-none placeholder:text-[color:var(--talk-widget-control-text)]"
                  />
                </label>
                {browsingApify ? (
                  <button
                    type="submit"
                    disabled={!apifyConfigured || apifyLoading}
                    className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-button)] px-4 text-xs font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    {apifyLoading ? (
                      <LoaderCircle className="size-3.5 animate-spin" />
                    ) : (
                      <Search className="size-3.5" />
                    )}
                    Search
                  </button>
                ) : null}
                <label className="relative shrink-0">
                  <span className="sr-only">Sort tools</span>
                  <select
                    value={sortBy}
                    onChange={(event) => {
                      setSortBy(
                        event.target.value as 'usage' | 'alphabetically',
                      )
                      resetCatalogResults()
                    }}
                    className="h-10 appearance-none rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] pl-3 pr-9 text-xs font-semibold text-[color:var(--talk-widget-heading-text)] outline-none transition hover:border-[color:var(--talk-accent-border)] focus:border-[color:var(--talk-accent-border)]"
                  >
                    <option value="usage">Popularity</option>
                    <option value="alphabetically">Alphabetical</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--talk-widget-control-text)]" />
                </label>
              </form>
              {searchText.trim() ? null : (
                <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--talk-widget-control-text)]">
                  {selectedCategory?.name ?? 'All tools'}
                </p>
              )}
              {error ? (
                <p className="mt-3 rounded-xl bg-red-950/35 px-3 py-2.5 text-xs text-red-300">
                  {error}
                </p>
              ) : null}
            </div>

            <div
              ref={catalogScrollAreaRef}
              className="talk-tools-scroll-area min-h-0 flex-1 overflow-y-auto p-5"
              onScroll={handleCatalogScroll}
            >
              {browsingApify && !apifyConfigured ? (
                <>
                  <p className="mb-4 text-sm leading-6 text-[color:var(--talk-widget-control-text)]">
                    Add your Apify token in Settings to search the store and run saved Actors.
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {connectedApifyActors.map(renderApifyActorCard)}
                  </div>
                </>
              ) : apifyLoading ? (
                <div
                  className="flex justify-center py-16 text-[color:var(--talk-widget-control-text)]"
                  role="status"
                  aria-label="Searching Apify Store"
                >
                  <LoaderCircle className="size-5 animate-spin" />
                </div>
              ) : noResults ? (
                <p className="py-16 text-center text-sm text-[color:var(--talk-widget-control-text)]">
                  No tools match that search.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {browsingApify
                    ? visibleApifyActors.map(renderApifyActorCard)
                    : browseIntegrations.map(renderIntegrationCard)}
                </div>
              )}
              {hasMoreCatalogIntegrations ? (
                <div
                  className="flex justify-center py-5 text-[color:var(--talk-widget-control-text)]"
                  role="status"
                  aria-label="Loading more tools"
                >
                  <LoaderCircle className="size-4 animate-spin" />
                </div>
              ) : null}
            </div>
          </div>
        </div>
    </div>
  )
}
