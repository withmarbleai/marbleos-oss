type CustomMcpServerPolicyModule = {
  MARBLE_MANAGED_MCP_SERVER_NAMES: Set<string>
  isUserConfiguredCustomMcpServerName: (name: string) => boolean
}

// @ts-expect-error The shared Electron policy is also consumed by the renderer.
import * as policyModule from '../../electron/custom-mcp-server-policy.mjs'

const policy = policyModule as CustomMcpServerPolicyModule

export const MARBLE_MANAGED_MCP_SERVER_NAMES =
  policy.MARBLE_MANAGED_MCP_SERVER_NAMES
export const isUserConfiguredCustomMcpServerName =
  policy.isUserConfiguredCustomMcpServerName
