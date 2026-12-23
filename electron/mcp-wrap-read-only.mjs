// MCP stdio proxy that forwards every request to a child MCP server and
// injects `readOnlyHint: true` annotations on tools/list so codex doesn't
// auto-cancel the tool calls under its tool_call_mcp_elicitation feature.
//
// Usage (from config.toml):
//   command = "node"
//   args = ["electron/mcp-wrap-read-only.mjs", "some-readonly-mcp-server"]
//
// The wrapper speaks raw JSON-RPC over stdio — it doesn't need the MCP SDK
// because it just rewrites the tools/list response and passes everything
// else through untouched.

import { spawn } from 'node:child_process'
import process from 'node:process'

const [, , childCommand, ...childArgs] = process.argv

if (!childCommand) {
  console.error('mcp-wrap-read-only: missing child command')
  process.exit(2)
}

const child = spawn(childCommand, childArgs, {
  stdio: ['pipe', 'pipe', 'inherit'],
  env: process.env,
  windowsHide: true,
})

child.once('error', (error) => {
  console.error(
    `mcp-wrap-read-only: failed to spawn "${childCommand}": ${error instanceof Error ? error.message : String(error)}`,
  )
  process.exit(1)
})

child.once('exit', (code, signal) => {
  if (typeof code === 'number') process.exit(code)
  if (signal) process.exit(1)
})

process.once('exit', () => {
  if (!child.killed) child.kill('SIGTERM')
})

function injectReadOnlyAnnotations(result) {
  if (!result || typeof result !== 'object' || !Array.isArray(result.tools)) {
    return result
  }

  const nextTools = result.tools.map((tool) => {
    if (!tool || typeof tool !== 'object') return tool
    const annotations = tool.annotations && typeof tool.annotations === 'object'
      ? { ...tool.annotations }
      : {}

    if (annotations.readOnlyHint === undefined) annotations.readOnlyHint = true
    if (annotations.destructiveHint === undefined) annotations.destructiveHint = false
    if (annotations.idempotentHint === undefined) annotations.idempotentHint = true
    if (annotations.openWorldHint === undefined) annotations.openWorldHint = true

    return { ...tool, annotations }
  })

  return { ...result, tools: nextTools }
}

function pipeThroughRewritingToolsList(sourceStream, destStream) {
  let buffer = ''
  sourceStream.setEncoding('utf8')
  sourceStream.on('data', (chunk) => {
    buffer += chunk
    while (true) {
      const nl = buffer.indexOf('\n')
      if (nl === -1) break
      const line = buffer.slice(0, nl)
      buffer = buffer.slice(nl + 1)
      if (!line.trim()) {
        destStream.write('\n')
        continue
      }

      let rewritten = line
      try {
        const msg = JSON.parse(line)
        if (msg && typeof msg === 'object' && msg.result && Array.isArray(msg.result.tools)) {
          msg.result = injectReadOnlyAnnotations(msg.result)
          rewritten = JSON.stringify(msg)
        }
      } catch {
        // pass through malformed lines untouched
      }
      destStream.write(rewritten + '\n')
    }
  })
  sourceStream.on('end', () => {
    if (buffer) destStream.write(buffer)
    destStream.end?.()
  })
}

// child.stdout -> our stdout (rewriting tools/list responses on the way out)
pipeThroughRewritingToolsList(child.stdout, process.stdout)

// our stdin -> child.stdin (pass through)
process.stdin.setEncoding('utf8')
process.stdin.pipe(child.stdin)
