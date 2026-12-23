import { createComposioClient, composioConnectionSummary } from './composio-client.mjs'
import { getProviderKey } from './provider-credentials.mjs'

let profilePath
let client

export function configureComposio(userDataPath) {
  profilePath = userDataPath
}

export function hasComposioKey() {
  return Boolean(getProviderKey('composio'))
}

export async function resetComposioSession() {
  client?.close()
  client = undefined
}

export function composioClient() {
  const apiKey = getProviderKey('composio')
  if (!apiKey) throw new Error('Add a Composio API key in Settings to connect apps.')
  client ??= createComposioClient({ userDataPath: profilePath, apiKey })
  return client
}

export function readComposioIntegration(toolkitSlug) {
  return composioClient().readIntegration(toolkitSlug)
}

export async function syncComposioConnections() {
  return hasComposioKey() ? composioClient().sync() : composioConnectionSummary([])
}

export async function handleComposioMcp(req, res) {
  if (req.method !== 'POST' && req.method !== 'DELETE') {
    res.writeHead(405, { allow: 'POST, DELETE' })
    res.end()
    return
  }
  if (!hasComposioKey()) {
    res.writeHead(503, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: 'Add a Composio API key in Settings to use integrations.' }))
    return
  }
  await composioClient().handleMcp(req, res)
}
