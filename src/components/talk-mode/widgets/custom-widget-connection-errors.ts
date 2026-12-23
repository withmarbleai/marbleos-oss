function formatConnectionList(connectionNames: string[]) {
  const quotedNames = connectionNames.map((name) => `"${name}"`)

  if (quotedNames.length === 1) {
    return quotedNames[0]
  }

  if (quotedNames.length === 2) {
    return quotedNames.join(' and ')
  }

  return `${quotedNames.slice(0, -1).join(', ')}, and ${quotedNames.at(-1)}`
}

function getConnectionName(
  connectionId: string,
  knownConnectionNames: ReadonlyMap<string, string>,
) {
  const knownName = knownConnectionNames.get(connectionId)?.trim()
  if (knownName) {
    return knownName
  }

  return connectionId.startsWith('mcp_')
    ? connectionId.slice('mcp_'.length)
    : connectionId
}

export function buildUnavailableCustomWidgetConnectionMessage(
  unavailableConnectionIds: string[],
  knownConnectionNames: ReadonlyMap<string, string>,
) {
  if (unavailableConnectionIds.length === 0) {
    return null
  }

  const connectionList = formatConnectionList(
    unavailableConnectionIds.map((connectionId) =>
      getConnectionName(connectionId, knownConnectionNames),
    ),
  )

  if (unavailableConnectionIds.length === 1) {
    return `The selected connection ${connectionList} is no longer available. Reconnect it or choose another connection.`
  }

  return `The selected connections ${connectionList} are no longer available. Reconnect them or choose other connections.`
}
