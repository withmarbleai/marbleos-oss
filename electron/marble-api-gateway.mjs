import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import http from 'node:http'
import { APIFY_RUN_PATH, IMAGE_GENERATION_PATH, IMAGE_EDIT_PATH } from './marble-api-config.mjs'
import { MANAGED_COMPOSIO_MCP_PATH } from './managed-composio-mcp-config.mjs'

const TOOL_PATHS = new Set([APIFY_RUN_PATH, IMAGE_GENERATION_PATH, IMAGE_EDIT_PATH])
const HOST = '127.0.0.1'

function sendJson(response, status, value) {
  const data = JSON.stringify(value)
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(data)
}

// Only the built-in MCP children know the random per-launch route. No caller
// supplies a destination URL, authentication header, or provider account.
export async function startMarbleApiGateway({ handleToolRequest, handleComposioMcp }) {
  const prefix = '/' + randomBytes(32).toString('hex')
  const server = http.createServer(async (request, response) => {
    try {
      const path = request.url.slice(prefix.length)
      if (request.headers.origin || !request.url.startsWith(prefix)) {
        return sendJson(response, 404, { error: { message: 'Unknown tool endpoint.' } })
      }
      if (path === MANAGED_COMPOSIO_MCP_PATH) {
        return await handleComposioMcp(request, response)
      }
      if (!TOOL_PATHS.has(path) || request.method !== 'POST') {
        return sendJson(response, 404, { error: { message: 'Unknown tool endpoint.' } })
      }
      const controller = new AbortController()
      response.once('close', () => {
        if (!response.writableEnded) controller.abort()
      })
      const chunks = []
      for await (const chunk of request) chunks.push(chunk)
      const result = await handleToolRequest(
        path, Buffer.concat(chunks), controller.signal, request.headers['content-type'],
      )
      if (!response.destroyed) sendJson(response, 200, result)
    } catch (error) {
      if (response.destroyed || response.writableEnded) return
      if (response.headersSent) {
        response.destroy()
        return
      }
      const status = error.statusCode >= 400 && error.statusCode <= 599 ? error.statusCode : 502
      if (error.retryAfter) response.setHeader('retry-after', error.retryAfter)
      sendJson(response, status, { error: { message: error.message } })
    }
  })
  server.listen(0, HOST)
  await once(server, 'listening')
  return {
    baseUrl: `http://${HOST}:${server.address().port}${prefix}`,
    close() {
      return new Promise(resolve => {
        server.close(resolve)
        server.closeAllConnections()
      })
    },
  }
}
