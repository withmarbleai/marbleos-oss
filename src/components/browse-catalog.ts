import {
  SHARED_CURATED_APIFY_SERVER_NAME,
  listAvailableCuratedApifyApps,
} from '../lib/curated-apify-apps'

export type BrowseCatalogInstallAction =
  | {
      type: 'curated_app'
      appId: string
      serverName: string
    }
  | {
      type: 'mcp_connector'
      serverName: string
      payload: AddCodexMcpServerInput
    }
  | {
      type: 'open_connections'
    }

export type BrowseCatalogItem = {
  id: string
  kind: 'curated_app' | 'connector'
  title: string
  shortLabel: string
  iconUrl?: string
  description: string
  category: string
  browseAppId?: string
  installAction?: BrowseCatalogInstallAction
  href?: string
}

function appAsset(path: string) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`
}

export const CATEGORY_ORDER = [
  'Productivity',
  'Research',
  'Automation',
  'Custom',
] as const

const CURATED_APIFY_BROWSE_ORDER = [
  'google-maps-scraper',
  'website-content-crawler',
  'tiktok-scraper',
  'instagram-scraper',
  'pinterest',
  'linkedin',
  'reddit',
]

function getCuratedBrowseRank(appId: string) {
  const index = CURATED_APIFY_BROWSE_ORDER.indexOf(appId)
  return index === -1 ? CURATED_APIFY_BROWSE_ORDER.length : index
}

const CURATED_APIFY_BROWSE_ITEMS: BrowseCatalogItem[] = listAvailableCuratedApifyApps()
  .slice()
  .sort((left, right) => {
    const rankDelta = getCuratedBrowseRank(left.id) - getCuratedBrowseRank(right.id)
    return rankDelta === 0 ? left.title.localeCompare(right.title) : rankDelta
  })
  .map((app) => ({
    id: app.id,
    kind: 'curated_app',
    title: app.title,
    shortLabel: app.shortLabel,
    iconUrl: appAsset(app.iconPath),
    description: app.description,
    category: app.category,
    browseAppId: app.groupId,
    installAction: {
      type: 'curated_app',
      appId: app.id,
      serverName: SHARED_CURATED_APIFY_SERVER_NAME,
    },
    href: app.href,
  }))

export function getBrowseCatalog() {
  return CURATED_APIFY_BROWSE_ITEMS
}

export const BROWSE_CATALOG: BrowseCatalogItem[] = getBrowseCatalog()
