export type CuratedApifyAppDefinition = {
  id: string
  isAvailable?: boolean
  title: string
  shortLabel: string
  description: string
  category: string
  iconPath: string
  href: string
  actorId: string
  toolName: string
  groupId: string
  groupName: string
  color: string
  toolExamples: Array<{
    label: string
    prompt: string
  }>
}

type CuratedApifyManifestModule = {
  SHARED_CURATED_APIFY_SERVER_NAME: string
  CONNECTED_APIFY_ACTOR_GROUP_PREFIX: string
  getRequiredProviderKey: (groupId: string) => 'openai' | 'apify' | null
  getCuratedApifyApp: (appId: string) => CuratedApifyAppDefinition
  getCuratedApifyAppByToolName: (toolName: string) => CuratedApifyAppDefinition | null
  listCuratedApifyApps: () => CuratedApifyAppDefinition[]
  listAvailableCuratedApifyApps: () => CuratedApifyAppDefinition[]
}

// @ts-expect-error The shared manifest lives in electron/ for packaged runtime use.
import * as manifestModule from '../../electron/curated-apify-apps.mjs'

const manifest = manifestModule as CuratedApifyManifestModule

export const SHARED_CURATED_APIFY_SERVER_NAME = manifest.SHARED_CURATED_APIFY_SERVER_NAME
export const CONNECTED_APIFY_ACTOR_GROUP_PREFIX = manifest.CONNECTED_APIFY_ACTOR_GROUP_PREFIX
export const getRequiredProviderKey = manifest.getRequiredProviderKey

export function getCuratedApifyApp(appId: string) {
  return manifest.getCuratedApifyApp(appId)
}

export function getCuratedApifyAppByToolName(toolName: string) {
  return manifest.getCuratedApifyAppByToolName(toolName)
}

export function listCuratedApifyApps() {
  return manifest.listCuratedApifyApps()
}

export function listAvailableCuratedApifyApps() {
  return manifest.listAvailableCuratedApifyApps()
}
