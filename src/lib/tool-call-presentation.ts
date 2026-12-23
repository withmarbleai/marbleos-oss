import type { ToolGroup } from '../components/apps-panel-model.ts'
import type { ProcessedItem } from './agent-event-processing.ts'
import {
  SHARED_CURATED_APIFY_SERVER_NAME,
  getCuratedApifyAppByToolName,
} from './curated-apify-apps.ts'

type McpToolCallItem = Extract<ProcessedItem, { kind: 'mcp-tool-call' }>

export type ToolCallPresentation = {
  label: string
  iconUrl: string | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function readString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function readStringArray(value: unknown) {
  return Array.isArray(value)
    ? value
        .map(readString)
        .filter((entry): entry is string => entry !== null)
    : []
}

function firstValue(values: string[]) {
  return values.length > 0 ? values[0] : null
}

function describeMultiple(values: string[], singular: string, plural: string) {
  if (values.length === 0) return null
  if (values.length === 1) return values[0]
  return `${values.length} ${plural || `${singular}s`}`
}

function formatLabelFromKey(value: string) {
  return value
    .split(/[_-]/)
    .filter(Boolean)
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(' ')
}

function appAsset(path: string) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`
}

export function formatCuratedApifyLabel(
  appId: string,
  rawArguments: unknown,
) {
  const args = isRecord(rawArguments) ? rawArguments : {}

  switch (appId) {
    case 'google-maps-scraper': {
      const searchTerm = readString(args.searchTerm)
      const location = readString(args.location)
      if (searchTerm && location) return `Find ${searchTerm} in ${location}`
      if (searchTerm) return `Find ${searchTerm} on Google Maps`
      return 'Search Google Maps'
    }
    case 'website-content-crawler': {
      const startUrl = readString(args.startUrl)
      return startUrl ? `Read ${startUrl}` : 'Read a website'
    }
    case 'google-search-results': {
      const query = readString(args.query)
      return query ? `Google: ${query}` : 'Search Google'
    }
    case 'tiktok-scraper': {
      const hashtags = readStringArray(args.hashtags).map((value) => `#${value.replace(/^#/, '')}`)
      const profiles = readStringArray(args.profiles).map((value) => `@${value.replace(/^@/, '')}`)
      const queries = readStringArray(args.searchQueries)
      const postUrls = readStringArray(args.postUrls)
      const target =
        describeMultiple(hashtags, 'hashtag', 'hashtags') ??
        describeMultiple(profiles, 'profile', 'profiles') ??
        describeMultiple(queries, 'search', 'searches') ??
        describeMultiple(postUrls, 'post', 'posts')
      return target ? `Search TikTok for ${target}` : 'Search TikTok'
    }
    case 'instagram-scraper': {
      const operation = readString(args.operation) ?? 'run'
      const search = readString(args.search)
      const searchType = readString(args.searchType)
      const directUrls = readStringArray(args.directUrls)
      if (operation === 'search_posts') {
        return search ? `Search Instagram posts for ${search}` : 'Search Instagram posts'
      }
      if (search) {
        return searchType ? `Search Instagram ${searchType}s for ${search}` : `Search Instagram for ${search}`
      }
      if (directUrls.length === 1) return `Read ${directUrls[0]}`
      if (directUrls.length > 1) return `Read ${directUrls.length} Instagram URLs`
      return 'Read Instagram'
    }
    case 'pinterest': {
      const queries = readStringArray(args.queries)
      const startUrls = readStringArray(args.startUrls)
      const target =
        describeMultiple(queries, 'search', 'searches') ??
        describeMultiple(startUrls, 'URL', 'URLs')
      return target ? `Search Pinterest for ${target}` : 'Search Pinterest'
    }
    case 'linkedin': {
      const operation = readString(args.operation)
      const searchQueries = readStringArray(args.searchQueries)
      const searchQuery = readString(args.searchQuery)
      const companies = readStringArray(args.companies)
      const publicIdentifiers = readStringArray(args.publicIdentifiers)
      const target =
        firstValue(searchQueries) ??
        searchQuery ??
        firstValue(companies) ??
        firstValue(publicIdentifiers)
      const action =
        operation === 'company_employees'
          ? 'Find LinkedIn employees'
          : operation === 'company_search'
            ? 'Search LinkedIn companies'
            : operation === 'profile_details'
              ? 'Read LinkedIn profiles'
              : operation === 'profile_posts'
                ? 'Read LinkedIn posts'
                : operation === 'profile_search'
                  ? 'Search LinkedIn profiles'
                  : 'Search LinkedIn posts'
      return target ? `${action} for ${target}` : action
    }
    case 'reddit': {
      const operation = readString(args.operation) ?? 'subreddit_posts'
      const subreddit = readString(args.subreddit)?.replace(/^r\//i, '') ?? null
      const searchQuery = readString(args.searchQuery)
      const userName = readString(args.userName)?.replace(/^u\//i, '') ?? null
      if (operation === 'search') {
        if (searchQuery && subreddit) return `Search r/${subreddit} for ${searchQuery}`
        return searchQuery ? `Search Reddit for ${searchQuery}` : 'Search Reddit'
      }
      if (operation === 'subreddit_posts') {
        return subreddit ? `Read top threads in r/${subreddit}` : 'Read top Reddit threads'
      }
      if (operation === 'user_posts') {
        return userName ? `Read posts by u/${userName}` : 'Read a Reddit user'
      }
      if (operation === 'post_comments') return 'Read Reddit comments'
      if (operation === 'post_content') return 'Read a Reddit post'
      if (operation === 'comment_context') return 'Read a Reddit discussion'
      return 'Read the Reddit front page'
    }
    default:
      throw new Error(`Missing reasoning rail label for curated Apify app "${appId}".`)
  }
}

function findConnectedActorGroup(
  actorId: string,
  toolGroups: ToolGroup[],
) {
  return toolGroups.find(
    (group) =>
      group.mcpServerName === SHARED_CURATED_APIFY_SERVER_NAME &&
      group.id === `apify_actor_${actorId}`,
  )
}

function findPublishedTool(
  item: McpToolCallItem,
  toolGroups: ToolGroup[],
) {
  for (const group of toolGroups) {
    if (group.mcpServerName !== item.server) continue
    const tool = group.tools.find((candidate) => candidate.name === item.tool)
    if (tool) return { group, tool }
  }
  return null
}

export function getMcpToolCallPresentation(
  item: McpToolCallItem,
  toolGroups: ToolGroup[] = [],
): ToolCallPresentation {
  const args = isRecord(item.arguments) ? item.arguments : {}
  const actorId = readString(args.actorId)

  if (
    item.server === SHARED_CURATED_APIFY_SERVER_NAME &&
    actorId &&
    (item.tool === 'run_apify_actor' || item.tool === 'get_apify_actor_input_schema')
  ) {
    const actorGroup = findConnectedActorGroup(actorId, toolGroups)
    if (actorGroup) {
      return {
        label:
          item.tool === 'run_apify_actor'
            ? `Run ${actorGroup.name}`
            : `Check inputs for ${actorGroup.name}`,
        iconUrl: actorGroup.iconUrl,
      }
    }

    return {
      label:
        item.tool === 'run_apify_actor'
          ? `Run Apify Actor ${actorId}`
          : `Check inputs for Apify Actor ${actorId}`,
      iconUrl: null,
    }
  }

  const curatedApp = getCuratedApifyAppByToolName(item.tool)
  if (curatedApp) {
    return {
      label: formatCuratedApifyLabel(curatedApp.id, item.arguments),
      iconUrl: appAsset(curatedApp.iconPath),
    }
  }

  const published = findPublishedTool(item, toolGroups)
  if (published) {
    const label =
      published.tool.displayName === published.group.name
        ? published.tool.displayName
        : `${published.group.name}: ${published.tool.displayName}`
    return {
      label,
      iconUrl: published.tool.iconUrl ?? published.group.iconUrl,
    }
  }

  const publishedGroup = toolGroups.find(
    (group) => group.mcpServerName === item.server,
  )
  if (publishedGroup) {
    return {
      label: `${publishedGroup.name}: ${formatLabelFromKey(item.tool)}`,
      iconUrl: publishedGroup.iconUrl,
    }
  }

  return {
    label: `${formatLabelFromKey(item.server)}: ${formatLabelFromKey(item.tool)}`,
    iconUrl: null,
  }
}
