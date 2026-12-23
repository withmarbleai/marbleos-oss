import assert from 'node:assert/strict'
import test from 'node:test'

import {
  collectShowFileArtifactsFromParsedEvents,
  extractShowFileArtifactFromParsedEvent,
  normalizeShowFileRelativePath,
} from '../../electron/show-file-artifacts.mjs'

const workspaceRoot = 'C:\\Users\\carwod\\OneDrive\\Desktop\\MarbleOS'

function appServerShowFileEvent({
  path = 'marble-output/arrival-brief-template.pdf',
  status = 'completed',
  error = null,
} = {}) {
  return {
    method: 'item/completed',
    params: {
      threadId: 'thread-1',
      turnId: 'turn-1',
      completedAtMs: 1_773_187_200_000,
      item: {
        id: 'show-file-call-1',
        type: 'mcpToolCall',
        server: 'marble_tools',
        tool: 'show_file',
        status,
        arguments: { path },
        appContext: null,
        pluginId: null,
        result: {
          content: [],
          structuredContent: {
            type: 'marble.show_file',
            path,
            absolutePath: `${workspaceRoot}\\${path.replace(/\//g, '\\')}`,
          },
          _meta: null,
        },
        error: error ? { message: String(error) } : null,
        durationMs: null,
      },
    },
  }
}

function execShowFileEvent(path = 'marble-output/report.pdf') {
  return {
    type: 'item.completed',
    item: {
      type: 'mcp_tool_call',
      server: 'marble_tools',
      tool: 'show_file',
      result: {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              type: 'marble.show_file',
              path,
              absolutePath: `${workspaceRoot}\\${path.replace(/\//g, '\\')}`,
            }),
          },
        ],
      },
    },
  }
}

test('extracts app-server show_file tool calls as file artifacts', () => {
  assert.deepEqual(
    extractShowFileArtifactFromParsedEvent(appServerShowFileEvent(), workspaceRoot),
    {
      groupId: '__show_file',
      label: 'File',
      relativePath: 'marble-output/arrival-brief-template.pdf',
    },
  )
})

test('extracts exec show_file tool calls as file artifacts', () => {
  assert.deepEqual(
    extractShowFileArtifactFromParsedEvent(execShowFileEvent(), workspaceRoot),
    {
      groupId: '__show_file',
      label: 'File',
      relativePath: 'marble-output/report.pdf',
    },
  )
})

test('ignores failed show_file calls', () => {
  assert.equal(
    extractShowFileArtifactFromParsedEvent(
      appServerShowFileEvent({
        status: 'failed',
        error: 'File not found',
      }),
      workspaceRoot,
    ),
    null,
  )
})

test('ignores MCP error show_file results', () => {
  const event = appServerShowFileEvent()
  event.params.item.error = { message: 'Tool returned an error.' }

  assert.equal(extractShowFileArtifactFromParsedEvent(event, workspaceRoot), null)
})

test('deduplicates repeated show_file paths while preserving order', () => {
  assert.deepEqual(
    collectShowFileArtifactsFromParsedEvents(
      [
        execShowFileEvent('marble-output/a.pdf'),
        appServerShowFileEvent({ path: 'marble-output/a.pdf' }),
        execShowFileEvent('marble-output/b.pdf'),
      ],
      workspaceRoot,
    ).map((artifact) => artifact.relativePath),
    ['marble-output/a.pdf', 'marble-output/b.pdf'],
  )
})

test('normalizes absolute Windows paths under the workspace', () => {
  assert.equal(
    normalizeShowFileRelativePath(
      'C:\\Users\\carwod\\OneDrive\\Desktop\\MarbleOS\\marble-output\\arrival-brief-template.pdf',
      workspaceRoot,
    ),
    'marble-output/arrival-brief-template.pdf',
  )
})

test('rejects absolute paths outside the workspace', () => {
  assert.equal(
    normalizeShowFileRelativePath(
      'C:\\Users\\carwod\\OneDrive\\Desktop\\arrival-brief-template.pdf',
      workspaceRoot,
    ),
    null,
  )
})
