import assert from 'node:assert/strict'
import test from 'node:test'

import { resolveWorkflowCardFileContexts } from '../../src/lib/workflow-card-files.ts'

test('resolves card file paths from selected and workspace metadata', () => {
  const selectedFiles = [
    { fileName: 'Selected.pdf', relativePath: 'Selected.pdf', size: 12 },
  ]
  const workspaceFiles = [
    { fileName: 'Workspace.csv', relativePath: 'data/Workspace.csv', size: 34 },
  ]

  const files = resolveWorkflowCardFileContexts({
    card: {
      filePaths: ['data/Workspace.csv', 'Selected.pdf', 'missing.pdf'],
    },
    selectedFiles,
    workspaceContextFiles: workspaceFiles,
  })

  assert.deepEqual(
    files.map((file) => file.relativePath),
    ['data/Workspace.csv', 'Selected.pdf'],
  )
})

test('excludes card-specific removed file paths', () => {
  const selectedFiles = [
    { fileName: 'Selected.pdf', relativePath: 'Selected.pdf', size: 12 },
  ]
  const workspaceFiles = [
    { fileName: 'Workspace.csv', relativePath: 'data/Workspace.csv', size: 34 },
  ]

  const files = resolveWorkflowCardFileContexts({
    card: {
      filePaths: ['Selected.pdf', 'data/Workspace.csv'],
      excludedFilePaths: ['Selected.pdf'],
    },
    selectedFiles,
    workspaceContextFiles: workspaceFiles,
  })

  assert.deepEqual(
    files.map((file) => file.relativePath),
    ['data/Workspace.csv'],
  )
})
