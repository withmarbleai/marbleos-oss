import { useEffect, useMemo, useRef, useState } from 'react'

import type { ToolGroup } from './apps-panel-model'
import { LEGACY_GOOGLE_SEARCH_GROUP_ID } from '../../shared/native-web-search.js'

export type WorkflowToolbarTooltipDescriptions = Record<string, string>

const TOOLBAR_TOOLTIP_FALLBACKS: Record<string, string> = {
  __builtin_pdf: 'Makes a shareable report.',
  __builtin_sheets: 'Analyzes spreadsheet data.',
  __builtin_spreadsheet: 'Compares options in a table.',
  __builtin_svg: 'Shows tradeoffs visually.',
  __builtin_graphic: 'Shows tradeoffs visually.',
  __builtin_slides: 'Turns this into a deck.',
  __builtin_html: 'Makes an interactive page.',
  __builtin_web_search: 'Adds current web results.',
  curated_app_google_maps_scraper: 'Adds local places.',
  [LEGACY_GOOGLE_SEARCH_GROUP_ID]: 'Adds current web results.',
  curated_app_instagram_scraper: 'Finds visual examples.',
  curated_app_linkedin: 'Finds professional leads.',
  curated_app_pinterest: 'Finds visual inspiration.',
  curated_app_reddit: 'Adds community opinions.',
  curated_app_tiktok_scraper: 'Finds short videos.',
  curated_app_website_content_crawler: 'Reads specific pages.',
  discord: 'Uses community chats.',
  gmail: 'Uses your email.',
  google: 'Analyzes spreadsheet data.',
  google_calendar: 'Uses your schedule.',
  google_docs: 'Drafts documents.',
  google_sheets: 'Analyzes spreadsheet data.',
  google_slides: 'Builds presentations.',
  hubspot: 'Uses CRM records.',
  notion: 'Uses workspace notes.',
  openai_docs: 'Finds OpenAI answers.',
  playwright: 'Tests browser flows.',
  slack: 'Searches team messages.',
}

function normalizeForMatch(value: string) {
  return value.trim().toLowerCase()
}

export function getWorkflowToolbarFallbackDescription(group: Pick<ToolGroup, 'id' | 'name'>) {
  const fallback = TOOLBAR_TOOLTIP_FALLBACKS[group.id]
  if (fallback) {
    return fallback
  }

  const name = normalizeForMatch(group.name)
  if (name.includes('google search') || name.includes('web search')) {
    return 'Adds current web results.'
  }
  if (name.includes('reddit')) {
    return 'Adds community opinions.'
  }
  if (name.includes('google maps') || name.includes('maps')) {
    return 'Adds local places.'
  }
  if (name.includes('linkedin')) {
    return 'Finds professional leads.'
  }
  if (name.includes('pinterest')) {
    return 'Finds visual inspiration.'
  }
  if (name.includes('instagram')) {
    return 'Finds visual examples.'
  }
  if (name.includes('tiktok')) {
    return 'Finds short videos.'
  }
  if (name.includes('slack')) {
    return 'Searches team messages.'
  }
  if (name.includes('notion')) {
    return 'Uses workspace notes.'
  }
  if (name.includes('docs') || name.includes('document')) {
    return 'Drafts documents.'
  }
  if (name.includes('slides') || name.includes('presentation')) {
    return 'Builds presentations.'
  }
  if (name.includes('sheets') || name.includes('spreadsheet')) {
    return 'Analyzes spreadsheet data.'
  }
  if (name.includes('pdf')) {
    return 'Makes a shareable report.'
  }
  if (name.includes('website')) {
    return 'Reads specific pages.'
  }
  if (name.includes('gmail') || name.includes('email')) {
    return 'Uses your email.'
  }
  if (name.includes('calendar')) {
    return 'Uses your schedule.'
  }
  if (name.includes('discord')) {
    return 'Uses community chats.'
  }
  if (name.includes('hubspot') || name.includes('crm')) {
    return 'Uses CRM records.'
  }
  if (name.includes('openai docs')) {
    return 'Finds OpenAI answers.'
  }
  if (name.includes('context7')) {
    return 'Finds developer docs.'
  }
  if (name.includes('apify')) {
    return 'Runs web automations.'
  }
  if (name.includes('playwright')) {
    return 'Tests browser flows.'
  }

  return 'Adds this tool.'
}

function buildToolbarTooltipSignature({
  groups,
  current,
  guidanceHistory,
}: {
  groups: ToolGroup[]
  current: AppWorkflowSuggestion[]
  guidanceHistory: WorkflowGuidanceEntry[]
}) {
  return JSON.stringify({
    groups: groups.map((group) => [group.id, group.name]),
    current: current.map((card) => [card.label, card.summary ?? '', card.prompt]),
    guidanceHistory: guidanceHistory.map((entry) => [entry.source, entry.text]),
  })
}

export function useWorkflowToolbarTooltipDescriptions({
  groups,
  current,
  guidanceHistory,
  enabled,
}: {
  groups: ToolGroup[]
  current: AppWorkflowSuggestion[]
  guidanceHistory: WorkflowGuidanceEntry[]
  enabled: boolean
}) {
  const [cachedDescriptionsBySignature, setCachedDescriptionsBySignature] = useState<
    Map<string, WorkflowToolbarTooltipDescriptions>
  >(() => new Map())
  const requestSeqRef = useRef(0)
  const signature = useMemo(
    () => buildToolbarTooltipSignature({ groups, current, guidanceHistory }),
    [current, groups, guidanceHistory],
  )
  const requestEnabled = enabled && groups.length > 0 && current.length > 0
  const cachedDescriptions = requestEnabled
    ? cachedDescriptionsBySignature.get(signature) ?? null
    : null

  useEffect(() => {
    if (!requestEnabled || cachedDescriptions) {
      return
    }

    const requestId = ++requestSeqRef.current
    const timeoutId = window.setTimeout(() => {
      void window.marble
        .generateWorkflowToolbarTooltips({
          groups: groups.map((group) => ({
            id: group.id,
            name: group.name,
            tools: [],
          })),
          current,
          guidanceHistory,
        })
        .then((result) => {
          if (requestId !== requestSeqRef.current) {
            return
          }

          setCachedDescriptionsBySignature((currentCache) => {
            const nextCache = new Map(currentCache)
            nextCache.set(signature, result.descriptions)
            return nextCache
          })
        })
        .catch(() => {
          if (requestId === requestSeqRef.current) {
            setCachedDescriptionsBySignature((currentCache) => {
              const nextCache = new Map(currentCache)
              nextCache.set(signature, {})
              return nextCache
            })
          }
        })
    }, 280)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [
    cachedDescriptions,
    current,
    groups,
    guidanceHistory,
    requestEnabled,
    signature,
  ])

  if (!requestEnabled) {
    return {}
  }

  if (cachedDescriptions) {
    return cachedDescriptions
  }

  return {}
}

export function formatWorkflowToolbarTooltip({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return `${title}\n${description}`
}
