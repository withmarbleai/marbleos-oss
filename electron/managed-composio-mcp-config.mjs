import { buildRemoveMcpServerConfigEdit } from './custom-mcp-config.mjs'

export const MANAGED_COMPOSIO_MCP_SERVER_NAME = 'marble_managed_composio'
export const MANAGED_COMPOSIO_MCP_PATH = '/composio/mcp'

const MANAGED_COMPOSIO_MCP_AUTHORIZATION = 'Bearer marble-local-gateway'

export function buildManagedComposioMcpServerConfig(url) {
  return {
    url,
    http_headers: {
      Authorization: MANAGED_COMPOSIO_MCP_AUTHORIZATION,
    },
  }
}

export function buildManagedComposioMcpConfigEdit(url) {
  if (url === null) return buildRemoveMcpServerConfigEdit(MANAGED_COMPOSIO_MCP_SERVER_NAME)
  return {
    keyPath: `mcp_servers.${MANAGED_COMPOSIO_MCP_SERVER_NAME}`,
    value: buildManagedComposioMcpServerConfig(url),
    mergeStrategy: 'replace',
  }
}
