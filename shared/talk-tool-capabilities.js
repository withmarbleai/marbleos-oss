
const TALK_SUGGESTED_TOOL_DEFINITIONS = Object.freeze([
  Object.freeze({
    id: 'playwright',
    name: 'Playwright',
    description:
      'Lets Marble operate websites in a browser by navigating pages, clicking controls, typing into fields, and submitting forms, including after the user signs in.',
    setupDescription:
      'Open Tools, click "Get more tools", then click "Custom MCP".',
    isConnected: (servers) =>
      servers.some((server) =>
        getMcpServerConnectionText(server).toLowerCase().includes('playwright'),
      ),
  }),
])

function isObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
}

function buildToolGroupCapabilityDescription(tools) {
  const descriptions = new Map()

  for (const tool of tools) {
    const displayName =
      typeof tool?.displayName === 'string' ? tool.displayName.trim() : ''
    const description =
      typeof tool?.description === 'string' ? tool.description.trim() : ''
    if (!description || descriptions.has(description)) {
      continue
    }

    descriptions.set(description, displayName)
  }

  if (descriptions.size === 1) {
    return descriptions.keys().next().value ?? ''
  }

  return Array.from(descriptions, ([description, displayName]) =>
    displayName ? `${displayName}: ${description}` : description,
  ).join('\n')
}

function readOptionalString(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : ''
}

function getMcpServerConnectionText(server) {
  if (!isObject(server)) {
    return ''
  }

  const transport = isObject(server.transport) ? server.transport : null
  const values = [readOptionalString(server.name)]

  if (transport?.type === 'stdio') {
    values.push(readOptionalString(transport.command))
    if (Array.isArray(transport.args)) {
      values.push(...transport.args.map(readOptionalString))
    }
  } else if (transport?.type === 'streamable_http') {
    values.push(readOptionalString(transport.url))
  }

  return values.filter(Boolean).join(' ')
}

function normalizeTalkSuggestedTool(value) {
  if (!isObject(value)) {
    return null
  }

  const id = readOptionalString(value.id)
  const name = readOptionalString(value.name)
  const description = readOptionalString(value.description)
  const setupDescription = readOptionalString(value.setupDescription)
  if (!id || !name || !description || !setupDescription) {
    return null
  }

  return { id, name, description, setupDescription }
}

export function buildTalkSuggestedToolsFromMcpServers(servers) {
  const configuredServers = Array.isArray(servers) ? servers : []

  return TALK_SUGGESTED_TOOL_DEFINITIONS.filter(
    (tool) => !tool.isConnected(configuredServers),
  ).map((tool) => ({
    id: tool.id,
    name: tool.name,
    description: tool.description,
    setupDescription: tool.setupDescription,
  }))
}

export function normalizeTalkSuggestedTools(value) {
  if (!Array.isArray(value)) {
    return []
  }

  const seenIds = new Set()
  const tools = []

  for (const item of value) {
    const tool = normalizeTalkSuggestedTool(item)
    if (!tool || seenIds.has(tool.id)) {
      continue
    }

    seenIds.add(tool.id)
    tools.push(tool)
  }

  return tools
}

function normalizeTalkExecutionTool(value) {
  if (!isObject(value)) {
    return null
  }

  const serverName = readOptionalString(value.serverName)
  const name = readOptionalString(value.name)
  if (!serverName || !name) {
    return null
  }

  const serverTitle = readOptionalString(value.serverTitle)
  const title = readOptionalString(value.title)
  const description = readOptionalString(value.description)
  const inputSchema = isObject(value.inputSchema) ? value.inputSchema : null

  return {
    serverName,
    ...(serverTitle ? { serverTitle } : {}),
    name,
    ...(title ? { title } : {}),
    ...(description ? { description } : {}),
    ...(inputSchema ? { inputSchema } : {}),
    ...(value.requiresSignIn === true ? { requiresSignIn: true } : {}),
  }
}

export function buildTalkExecutionToolsFromMcpServerStatuses(statuses) {
  if (!Array.isArray(statuses)) {
    return []
  }

  const tools = []

  for (const status of [...statuses].sort((left, right) =>
    readOptionalString(left?.name).localeCompare(readOptionalString(right?.name)),
  )) {
    if (!isObject(status) || readOptionalString(status.transportError)) {
      continue
    }

    const serverName = readOptionalString(status.name)
    if (!serverName) {
      continue
    }

    const serverTitle =
      readOptionalString(status.serverInfo?.title) ||
      readOptionalString(status.displayMetadata?.displayName)
    const requiresSignIn = status.authStatus === 'notLoggedIn'
    const toolEntries = isObject(status.tools)
      ? Object.entries(status.tools).sort(([left], [right]) => left.localeCompare(right))
      : []

    for (const [reportedName, tool] of toolEntries) {
      if (!isObject(tool)) {
        continue
      }

      const normalized = normalizeTalkExecutionTool({
        serverName,
        serverTitle,
        name: readOptionalString(reportedName) || readOptionalString(tool.name),
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
        requiresSignIn,
      })
      if (normalized) {
        tools.push(normalized)
      }
    }
  }

  return tools
}

export function normalizeTalkExecutionTools(value) {
  if (!Array.isArray(value)) {
    return []
  }

  const seenKeys = new Set()
  const tools = []

  for (const item of value) {
    const tool = normalizeTalkExecutionTool(item)
    if (!tool) {
      continue
    }

    const key = `${tool.serverName}:${tool.name}`
    if (seenKeys.has(key)) {
      continue
    }

    seenKeys.add(key)
    tools.push(tool)
  }

  return tools
}

export function getTalkExecutionToolContextCounts(executionTools) {
  const serverNames = new Set()
  let schemaCount = 0

  for (const tool of executionTools) {
    serverNames.add(tool.serverName)
    if (isObject(tool.inputSchema)) {
      schemaCount += 1
    }
  }

  return {
    serverCount: serverNames.size,
    toolCount: executionTools.length,
    schemaCount,
  }
}

export function buildTalkAvailableToolsForGroups(groups) {
  if (!Array.isArray(groups)) {
    return []
  }

  return groups
    .filter((group) => group && typeof group === 'object')
    .map((group) => {
      const id = typeof group.id === 'string' ? group.id.trim() : ''
      const name = typeof group.name === 'string' ? group.name.trim() : ''
      const description = buildToolGroupCapabilityDescription(
        Array.isArray(group.tools) ? group.tools : [],
      )
      const mcpServerName =
        typeof group.mcpServerName === 'string' ? group.mcpServerName.trim() : ''
      const mcpTools = mcpServerName
        ? (Array.isArray(group.tools) ? group.tools : [])
            .map((tool) => {
              const name = typeof tool?.name === 'string' ? tool.name.trim() : ''
              const title =
                typeof tool?.displayName === 'string' ? tool.displayName.trim() : ''
              const toolDescription =
                typeof tool?.description === 'string' ? tool.description.trim() : ''
              const inputSchema = isObject(tool?.inputSchema)
                ? tool.inputSchema
                : null

              return {
                name,
                ...(title ? { title } : {}),
                ...(toolDescription ? { description: toolDescription } : {}),
                ...(inputSchema ? { inputSchema } : {}),
              }
            })
            .filter((tool) => tool.name)
        : []

      return {
        id,
        name,
        ...(description ? { description } : {}),
        ...(mcpServerName
          ? {
              mcpServer: {
                name: mcpServerName,
                tools: mcpTools,
              },
            }
          : {}),
      }
    })
    .filter((tool) => tool.id && tool.name)
}

export function normalizeTalkAvailableTools(value) {
  if (!Array.isArray(value)) {
    return []
  }

  const seenIds = new Set()
  const tools = []

  for (const tool of value) {
    if (!tool || typeof tool !== 'object') {
      continue
    }

    const id = typeof tool.id === 'string' ? tool.id.trim() : ''
    const name = typeof tool.name === 'string' ? tool.name.trim() : ''
    const description =
      typeof tool.description === 'string'
        ? tool.description.trim()
        : ''
    const mcpServerSource = isObject(tool.mcpServer) ? tool.mcpServer : null
    const mcpServerName =
      typeof mcpServerSource?.name === 'string'
        ? mcpServerSource.name.trim()
        : ''
    const mcpTools = Array.isArray(mcpServerSource?.tools)
      ? mcpServerSource.tools
          .map((mcpTool) => {
            if (!isObject(mcpTool)) {
              return null
            }

            const mcpToolName =
              typeof mcpTool.name === 'string' ? mcpTool.name.trim() : ''
            if (!mcpToolName) {
              return null
            }

            const title =
              typeof mcpTool.title === 'string' ? mcpTool.title.trim() : ''
            const mcpToolDescription =
              typeof mcpTool.description === 'string'
                ? mcpTool.description.trim()
                : ''
            const inputSchema = isObject(mcpTool.inputSchema)
              ? mcpTool.inputSchema
              : null

            return {
              name: mcpToolName,
              ...(title ? { title } : {}),
              ...(mcpToolDescription ? { description: mcpToolDescription } : {}),
              ...(inputSchema ? { inputSchema } : {}),
            }
          })
          .filter(Boolean)
      : []

    if (!id || !name || seenIds.has(id)) {
      continue
    }

    seenIds.add(id)
    tools.push({
      id,
      name,
      ...(description ? { description } : {}),
      ...(mcpServerName
        ? {
            mcpServer: {
              name: mcpServerName,
              tools: mcpTools,
            },
          }
        : {}),
    })
  }

  return tools
}

export function getTalkMcpToolContextCounts(availableTools) {
  let serverCount = 0
  let toolCount = 0
  let schemaCount = 0

  for (const toolGroup of availableTools) {
    const mcpTools = toolGroup?.mcpServer?.tools
    if (!Array.isArray(mcpTools)) {
      continue
    }

    serverCount += 1
    toolCount += mcpTools.length
    schemaCount += mcpTools.filter((tool) => isObject(tool?.inputSchema)).length
  }

  return { serverCount, toolCount, schemaCount }
}
