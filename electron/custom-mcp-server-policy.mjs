import { SHARED_CURATED_APIFY_SERVER_NAME } from './curated-apify-apps.mjs'

export const MARBLE_MANAGED_MCP_SERVER_NAMES = new Set([
  'codex_apps',
  'codex-apps',
  'marble_tools',
  'marble-tools',
  'marble_managed_composio',
  SHARED_CURATED_APIFY_SERVER_NAME,
])

export function isUserConfiguredCustomMcpServerName(name) {
  return Boolean(name) && !MARBLE_MANAGED_MCP_SERVER_NAMES.has(name)
}
