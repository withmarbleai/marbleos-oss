export type TalkToolCapability = {
  name?: string
  displayName: string
  description: string
  inputSchema?: Record<string, unknown>
}

export type TalkToolCapabilityGroup = {
  id: string
  name: string
  mcpServerName?: string
  tools: TalkToolCapability[]
}

export type TalkMcpTool = {
  name: string
  title?: string
  description?: string
  inputSchema?: Record<string, unknown>
}

export type TalkAvailableTool = {
  id: string
  name: string
  description?: string
  mcpServer?: {
    name: string
    tools: TalkMcpTool[]
  }
}

export type TalkExecutionTool = {
  serverName: string
  serverTitle?: string
  name: string
  title?: string
  description?: string
  inputSchema?: Record<string, unknown>
  requiresSignIn?: boolean
}

export type TalkSuggestedTool = {
  id: string
  name: string
  description: string
  setupDescription: string
}

export type TalkSuggestedMcpServer = {
  name: string
  transport:
    | {
        type: 'stdio'
        command: string
        args: string[] | null
      }
    | {
        type: 'streamable_http'
        url: string
      }
}

export type TalkExecutionMcpServerStatus = {
  name: string
  serverInfo?: {
    title?: string | null
  } | null
  displayMetadata?: {
    displayName?: string | null
  } | null
  tools: Record<
    string,
    {
      name?: string | null
      title?: string | null
      description?: string | null
      inputSchema?: Record<string, unknown> | null
    }
  >
  authStatus?: string | null
  transportError?: string | null
}

export function buildTalkAvailableToolsForGroups(
  groups: TalkToolCapabilityGroup[],
): TalkAvailableTool[]

export function normalizeTalkAvailableTools(value: unknown): TalkAvailableTool[]

export function buildTalkExecutionToolsFromMcpServerStatuses(
  statuses: TalkExecutionMcpServerStatus[],
): TalkExecutionTool[]

export function normalizeTalkExecutionTools(value: unknown): TalkExecutionTool[]

export function buildTalkSuggestedToolsFromMcpServers(
  servers: TalkSuggestedMcpServer[],
): TalkSuggestedTool[]

export function normalizeTalkSuggestedTools(value: unknown): TalkSuggestedTool[]

export function getTalkExecutionToolContextCounts(
  executionTools: TalkExecutionTool[],
): {
  serverCount: number
  toolCount: number
  schemaCount: number
}

export function getTalkMcpToolContextCounts(availableTools: TalkAvailableTool[]): {
  serverCount: number
  toolCount: number
  schemaCount: number
}
