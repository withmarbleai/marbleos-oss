import {
  Check,
  LoaderCircle,
  Puzzle,
  Sparkles,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { CATEGORY_ORDER, type BrowseCatalogItem } from './browse-catalog'
import { SHARED_CURATED_APIFY_SERVER_NAME, getCuratedApifyApp } from '../lib/curated-apify-apps'

export type BrowsePanelProps = {
  apifyConfigured: boolean
  onSetupApify: () => void
  catalog: BrowseCatalogItem[]
  serverMap: Map<string, CodexMcpServerSummary>
  installedCuratedAppIds: string[]
  busyAction: string | null
  errorMessage?: string | null
  onInstallItem: (item: BrowseCatalogItem) => void
  onOpenInstalledApp: (item: BrowseCatalogItem) => void
  onOpenConnections: () => void
  onOpenExternalUrl: (url: string) => void
  onLoginServer: (name: string) => void
}

function kindIcon(kind: BrowseCatalogItem['kind']) {
  return kind === 'curated_app' ? Sparkles : Puzzle
}

function itemInstalled(
  item: BrowseCatalogItem,
  serverMap: Map<string, CodexMcpServerSummary>,
  installedCuratedAppIds: string[],
) {
  if (!item.installAction) {
    return false
  }

  if (item.installAction.type === 'curated_app') {
    const app = getCuratedApifyApp(item.installAction.appId)
    return (
      installedCuratedAppIds.includes(app.id) &&
      serverMap.has(SHARED_CURATED_APIFY_SERVER_NAME)
    )
  }

  if (item.installAction.type === 'mcp_connector') {
    return serverMap.has(item.installAction.serverName)
  }

  return false
}

function isAuthenticatedServer(server: CodexMcpServerSummary | undefined) {
  return ['authenticated', 'logged_in', 'authorized'].includes(server?.auth_status ?? '')
}

function canLoginServer(server: CodexMcpServerSummary | undefined) {
  if (!server || server.transport.type !== 'streamable_http') {
    return false
  }

  const authStatus = server.auth_status ?? ''
  return authStatus !== '' && authStatus !== 'unsupported'
}

function itemActionLabel(
  item: BrowseCatalogItem,
  installed: boolean,
  server: CodexMcpServerSummary | undefined,
) {
  if (installed && item.kind === 'curated_app') {
    return 'Open'
  }

  if (installed && item.browseAppId) {
    return 'Open'
  }

  if (installed && canLoginServer(server) && !isAuthenticatedServer(server)) {
    return 'Connect'
  }

  if (installed) {
    return 'Manage'
  }

  if (!item.installAction) {
    return 'Learn more'
  }

  if (item.installAction.type === 'open_connections') {
    return 'Setup'
  }

  return 'Get'
}

function showsConnectedIndicator(
  item: BrowseCatalogItem,
  installed: boolean,
  server: CodexMcpServerSummary | undefined,
) {
  if (!installed) {
    return false
  }

  if (canLoginServer(server) && !isAuthenticatedServer(server)) {
    return false
  }

  if (item.kind === 'curated_app') {
    return true
  }

  return item.browseAppId !== undefined
}

export function BrowsePanel({
  apifyConfigured,
  onSetupApify,
  catalog,
  serverMap,
  installedCuratedAppIds,
  busyAction,
  errorMessage,
  onInstallItem,
  onOpenInstalledApp,
  onOpenConnections,
  onLoginServer,
}: BrowsePanelProps) {
  // Filters hidden while catalog is small
  const [query, _setQuery] = useState('')
  const [filter, _setFilter] = useState<'all' | 'apps' | 'connectors'>('all')
  void _setQuery; void _setFilter

  const visibleItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()

    return catalog.filter((item) => {
      if (filter === 'apps' && item.kind !== 'curated_app') {
        return false
      }

      if (filter === 'connectors' && item.kind !== 'connector') {
        return false
      }

      if (!normalizedQuery) {
        return true
      }

      const haystack = [
        item.title,
        item.shortLabel,
        item.description,
        item.category,
      ]
        .join(' ')
        .toLowerCase()

      return haystack.includes(normalizedQuery)
    })
  }, [catalog, filter, query])

  const sections = useMemo(() => {
    const byCategory = new Map<string, BrowseCatalogItem[]>()
    for (const item of visibleItems) {
      const list = byCategory.get(item.category) ?? []
      list.push(item)
      byCategory.set(item.category, list)
    }
    const ordered: { category: string; items: BrowseCatalogItem[] }[] = []
    for (const cat of CATEGORY_ORDER) {
      const items = byCategory.get(cat)
      if (items) {
        ordered.push({ category: cat, items })
        byCategory.delete(cat)
      }
    }
    for (const [cat, items] of byCategory) {
      ordered.push({ category: cat, items })
    }
    return ordered
  }, [visibleItems])

  function handleAction(
    item: BrowseCatalogItem,
    installed: boolean,
    server: CodexMcpServerSummary | undefined,
  ) {
    if (installed && canLoginServer(server) && !isAuthenticatedServer(server)) {
      onLoginServer(server!.name)
      return
    }

    if (installed && item.kind === 'curated_app') {
      onOpenInstalledApp(item)
      return
    }

    if (installed && item.browseAppId) {
      onOpenInstalledApp(item)
      return
    }

    if (installed || item.installAction?.type === 'open_connections') {
      onOpenConnections()
      return
    }

    onInstallItem(item)
  }

  function renderCard(item: BrowseCatalogItem) {
    const Icon = kindIcon(item.kind)
    const serverName =
      item.installAction &&
      item.installAction.type === 'mcp_connector'
        ? item.installAction.serverName
        : null
    const server = serverName ? serverMap.get(serverName) : undefined
    const installed = itemInstalled(
      item,
      serverMap,
      installedCuratedAppIds,
    )
    const needsApify = item.kind === 'curated_app' && !apifyConfigured
    const effectivelyInstalled = installed && !needsApify
    const actionLabel = needsApify
      ? 'Add Apify key'
      : itemActionLabel(item, effectivelyInstalled, server)
    const useInstalledButtonStyle = effectivelyInstalled
    const isBusy =
      busyAction !== null &&
        item.installAction !== undefined &&
        (item.installAction.type === 'curated_app' ||
          item.installAction.type === 'mcp_connector') &&
        (item.installAction.type === 'curated_app'
          ? busyAction === `add:curated_app:${item.installAction.appId}`
          : busyAction.endsWith(`:${item.installAction.serverName}`))
    const blockedByOtherMcpAction =
      busyAction !== null &&
      !isBusy &&
      item.installAction !== undefined &&
      actionLabel !== 'Open'
    const actionDisabled = isBusy || blockedByOtherMcpAction
    const showConnectedIndicator =
      !isBusy &&
      showsConnectedIndicator(item, effectivelyInstalled, server)

    return (
      <article key={item.id} className="flex items-center gap-3.5 py-4 pr-4">
        <span className="relative shrink-0">
          {item.iconUrl ? (
            <span className="flex size-[52px] items-center justify-center overflow-hidden rounded-[14px] bg-white/6 shadow-sm shadow-black/25">
              <img
                src={item.iconUrl}
                alt=""
                className="size-[44px] object-contain"
              />
            </span>
          ) : (
            <span className="flex size-[52px] items-center justify-center rounded-[14px] bg-[rgba(122,172,202,0.10)] text-[#7aacca] shadow-sm shadow-black/25">
              <Icon className="size-[22px]" />
            </span>
          )}
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-semibold text-white">
            {item.title}
          </p>
          <p className="mt-0.5 text-[12px] leading-[1.45] text-[#9ba8b5]">
            {item.description}
          </p>
        </div>

        <div className="shrink-0">
          {showConnectedIndicator ? (
            <span
              role="status"
              aria-label={`${item.title} connected`}
              className="inline-flex items-center gap-1.5 px-[6px] py-[6px] text-[13px] font-medium text-[#7e8a96]"
            >
              <Check className="size-3.5 text-[#7e8a96]" strokeWidth={2.5} />
              Connected
            </span>
          ) : (
            <button
              type="button"
              disabled={actionDisabled}
              onClick={needsApify ? onSetupApify : () => handleAction(item, effectivelyInstalled, server)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full px-[18px] py-[6px] text-[13px] font-bold transition ${
                useInstalledButtonStyle
                  ? 'bg-white/10 text-[#d0dce6] hover:bg-white/15'
                  : 'bg-[#1d5070] text-[#7ec2f0] hover:bg-[#245d80]'
              } disabled:opacity-40`}
            >
              {isBusy ? <LoaderCircle className="size-3 animate-spin" /> : null}
              {actionLabel}
            </button>
          )}
        </div>
      </article>
    )
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
      {errorMessage ? (
        <div className="mb-3 rounded-xl border border-red-500/20 bg-red-900/20 px-3 py-2.5 text-sm text-red-300">
          {errorMessage}
        </div>
      ) : null}

      {/* Filter tabs and search bar — hidden while catalog is small
      <div className="sticky top-0 z-10 -mx-4 mb-3 bg-[rgba(34,39,46,0.97)] px-4 pb-3 pt-1 backdrop-blur-md">
        <div className="flex items-center gap-1.5">
          {[
            ['all', 'All'],
            ['apps', 'Apps'],
            ['connectors', 'Connectors'],
          ].map(([value, label]) => {
            const active = filter === value

            return (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value as typeof filter)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'bg-[#2f4554] text-[#dce9f2]'
                    : 'text-[#6b7a88] hover:text-[#a0b0be]'
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>

        <div className="mt-2.5">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search..."
            className="w-full rounded-lg border border-white/6 bg-white/4 px-3 py-1.5 text-[13px] text-[#e4e8ed] placeholder:text-[#4a5565] focus:outline-none focus:ring-1 focus:ring-[#7aacca]/30"
          />
        </div>
      </div>
      */}

      {visibleItems.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-sm text-[#6b7a88]">No results found.</p>
        </div>
      ) : (
        <div>
          {sections.map((section, idx) => (
            <div key={section.category} className={idx > 0 ? 'mt-6' : ''}>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#6b7a88]">
                {section.category}
              </p>
              <div className="grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3 [&>*:nth-child(n+3)]:border-t [&>*:nth-child(n+3)]:border-white/[0.06] xl:[&>*]:!border-t-0 xl:[&>*:nth-child(n+4)]:!border-t xl:[&>*:nth-child(n+4)]:!border-white/[0.06]">
                {section.items.map(renderCard)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
