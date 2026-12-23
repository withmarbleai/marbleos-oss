import { CURATED_APIFY_TOOL_EXAMPLES_BY_APP_ID } from './prompts/curated-apify-app-prompts.mjs'
import { LEGACY_GOOGLE_SEARCH_GROUP_ID } from '../shared/native-web-search.js'

export const SHARED_CURATED_APIFY_SERVER_NAME = 'marble_curated_apps'

export const CURATED_APIFY_APPS = {
  'google-maps-scraper': {
    id: 'google-maps-scraper',
    title: 'Google Maps',
    shortLabel: 'Google Maps',
    description:
      'Find businesses, ratings, addresses, and contact details from Google Maps.',
    category: 'Research',
    iconPath: 'icons/apps/google-maps.png',
    href: 'https://apify.com/compass/crawler-google-places',
    actorId: 'compass/crawler-google-places',
    toolName: 'google_maps_scraper',
    groupId: 'curated_app_google_maps_scraper',
    groupName: 'Google Maps',
    color: '#4285f4',
    toolExamples: CURATED_APIFY_TOOL_EXAMPLES_BY_APP_ID['google-maps-scraper'],
  },
  'website-content-crawler': {
    id: 'website-content-crawler',
    title: 'Website Reader',
    shortLabel: 'Website Reader',
    description:
      'Read website pages and pull back clean text and markdown for research or content review.',
    category: 'Research',
    iconPath: 'icons/web-search.svg',
    href: 'https://apify.com/apify/website-content-crawler',
    actorId: 'apify/website-content-crawler',
    toolName: 'website_content_crawler',
    groupId: 'curated_app_website_content_crawler',
    groupName: 'Website Reader',
    color: '#45ba63',
    toolExamples: CURATED_APIFY_TOOL_EXAMPLES_BY_APP_ID['website-content-crawler'],
  },
  'google-search-results': {
    id: 'google-search-results',
    isAvailable: false,
    title: 'Google Search',
    shortLabel: 'Google Search',
    description:
      'Extract structured Google search results with titles, URLs, and snippets.',
    category: 'Research',
    iconPath: 'icons/apps/google-search.webp',
    href: 'https://apify.com/apify/google-search-scraper',
    actorId: 'apify/google-search-scraper',
    toolName: 'google_search_results',
    groupId: LEGACY_GOOGLE_SEARCH_GROUP_ID,
    groupName: 'Google Search',
    color: '#4a90d9',
    toolExamples: CURATED_APIFY_TOOL_EXAMPLES_BY_APP_ID['google-search-results'],
  },
  'tiktok-scraper': {
    id: 'tiktok-scraper',
    title: 'TikTok',
    shortLabel: 'TikTok',
    description:
      'Extract TikTok posts from hashtags, profiles, or search results.',
    category: 'Research',
    iconPath: 'icons/apps/tiktok.png',
    href: 'https://apify.com/clockworks/tiktok-scraper',
    actorId: 'clockworks/tiktok-scraper',
    toolName: 'tiktok_scraper',
    groupId: 'curated_app_tiktok_scraper',
    groupName: 'TikTok',
    color: '#111111',
    toolExamples: CURATED_APIFY_TOOL_EXAMPLES_BY_APP_ID['tiktok-scraper'],
  },
  'instagram-scraper': {
    id: 'instagram-scraper',
    title: 'Instagram',
    shortLabel: 'Instagram',
    description:
      'Search Instagram topics and hashtag feeds, read reels with optional transcripts, analyze hashtags, and scrape profiles, posts, places, comments, mentions, and stories.',
    category: 'Research',
    iconPath: 'icons/apps/instagram.svg',
    href: 'https://apify.com/apify/instagram-scraper',
    actorId: 'apify/instagram-scraper',
    toolName: 'instagram_scraper',
    groupId: 'curated_app_instagram_scraper',
    groupName: 'Instagram',
    color: '#e4405f',
    toolExamples: CURATED_APIFY_TOOL_EXAMPLES_BY_APP_ID['instagram-scraper'],
  },
  pinterest: {
    id: 'pinterest',
    title: 'Pinterest',
    shortLabel: 'Pinterest',
    description:
      'Search Pinterest pins, boards, profiles, and videos for visual content research.',
    category: 'Research',
    iconPath: 'icons/apps/pinterest.webp',
    href: 'https://apify.com/fatihtahta/pinterest-scraper-search',
    actorId: 'fatihtahta/pinterest-scraper-search',
    toolName: 'pinterest_scraper',
    groupId: 'curated_app_pinterest',
    groupName: 'Pinterest',
    color: '#e60023',
    toolExamples: CURATED_APIFY_TOOL_EXAMPLES_BY_APP_ID.pinterest,
  },
  linkedin: {
    id: 'linkedin',
    title: 'LinkedIn',
    shortLabel: 'LinkedIn',
    description:
      'Search LinkedIn posts, discover profiles and companies, list company employees, and enrich public profile details.',
    category: 'Research',
    iconPath: 'icons/apps/linkedin.png',
    href: 'https://apify.com/harvestapi/linkedin-post-search',
    actorId: 'harvestapi/linkedin-post-search',
    toolName: 'linkedin',
    groupId: 'curated_app_linkedin',
    groupName: 'LinkedIn',
    color: '#0a66c2',
    toolExamples: CURATED_APIFY_TOOL_EXAMPLES_BY_APP_ID.linkedin,
  },
  reddit: {
    id: 'reddit',
    title: 'Reddit',
    shortLabel: 'Reddit',
    description:
      'Search Reddit posts, scan subreddits, and pull public post comments.',
    category: 'Research',
    iconPath: 'icons/reddit.png',
    href: 'https://apify.com/automation-lab/reddit-scraper',
    actorId: 'automation-lab/reddit-scraper',
    toolName: 'reddit',
    groupId: 'curated_app_reddit',
    groupName: 'Reddit',
    color: '#ff5700',
    toolExamples: CURATED_APIFY_TOOL_EXAMPLES_BY_APP_ID.reddit,
  },
}

export const CURATED_APIFY_APP_IDS = Object.keys(CURATED_APIFY_APPS)

export const MAX_CURATED_APIFY_ITEMS = 50
export const MAX_CONNECTED_APIFY_ITEMS = 100

const instagramSearchActor = 'apify/instagram-search-scraper'
const actorByOperation = {
  'google-maps-scraper': { run: CURATED_APIFY_APPS['google-maps-scraper'].actorId },
  'website-content-crawler': { run: CURATED_APIFY_APPS['website-content-crawler'].actorId },
  'google-search-results': { run: CURATED_APIFY_APPS['google-search-results'].actorId },
  'tiktok-scraper': { run: CURATED_APIFY_APPS['tiktok-scraper'].actorId },
  'instagram-scraper': {
    run: CURATED_APIFY_APPS['instagram-scraper'].actorId,
    discover: instagramSearchActor,
    search_posts: instagramSearchActor,
    hashtag_posts: 'apify/instagram-hashtag-scraper',
    reels: 'apify/instagram-reel-scraper',
    hashtag_analytics: 'apify/instagram-hashtag-analytics-scraper',
  },
  pinterest: { search: CURATED_APIFY_APPS.pinterest.actorId },
  linkedin: {
    post_search: CURATED_APIFY_APPS.linkedin.actorId,
    profile_posts: 'harvestapi/linkedin-profile-posts',
    profile_details: 'harvestapi/linkedin-profile-scraper',
    profile_search: 'harvestapi/linkedin-profile-search',
    company_search: 'harvestapi/linkedin-company-search',
    company_employees: 'harvestapi/linkedin-company-employees',
  },
  reddit: { scrape: CURATED_APIFY_APPS.reddit.actorId },
}

export function getCuratedActorId(appId, operation) {
  if (!Object.hasOwn(actorByOperation, appId) || !Object.hasOwn(actorByOperation[appId], operation)) {
    throw new Error(`Unsupported Apify operation "${operation}" for "${appId}".`)
  }
  return actorByOperation[appId][operation]
}

export const AVAILABLE_CURATED_APIFY_APP_IDS = CURATED_APIFY_APP_IDS.filter(
  (appId) => CURATED_APIFY_APPS[appId].isAvailable !== false,
)

export const CONNECTED_APIFY_ACTOR_GROUP_PREFIX = 'apify_actor_'
const apifyGroupIds = new Set(AVAILABLE_CURATED_APIFY_APP_IDS.map(id => CURATED_APIFY_APPS[id].groupId))

export function getRequiredProviderKey(groupId) {
  if (groupId === '__builtin_svg') return 'openai'
  if (apifyGroupIds.has(groupId) || groupId?.startsWith(CONNECTED_APIFY_ACTOR_GROUP_PREFIX)) {
    return 'apify'
  }
  return null
}

export const CURATED_APIFY_TOOL_NAME_TO_APP_ID = Object.fromEntries(
  Object.values(CURATED_APIFY_APPS).map((app) => [app.toolName, app.id]),
)


export function getCuratedApifyApp(appId) {
  const normalizedAppId = typeof appId === 'string' ? appId.trim().toLowerCase() : ''
  const definition = CURATED_APIFY_APPS[normalizedAppId]

  if (!definition) {
    throw new Error(`Unknown curated Apify app "${appId ?? ''}".`)
  }

  return definition
}

export function getCuratedApifyAppByToolName(toolName) {
  const normalizedToolName = typeof toolName === 'string' ? toolName.trim() : ''
  const appId = CURATED_APIFY_TOOL_NAME_TO_APP_ID[normalizedToolName]
  return appId ? CURATED_APIFY_APPS[appId] : null
}

export function listCuratedApifyApps() {
  return CURATED_APIFY_APP_IDS.map((appId) => CURATED_APIFY_APPS[appId])
}

export function listAvailableCuratedApifyApps() {
  return AVAILABLE_CURATED_APIFY_APP_IDS.map((appId) => CURATED_APIFY_APPS[appId])
}
