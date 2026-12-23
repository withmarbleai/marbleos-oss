import assert from 'node:assert/strict'
import test from 'node:test'

import { sanitizeSuggestionFilePaths } from '../../electron/workflow-suggestion-file-paths.mjs'

test('selected-file suggestions keep only exact eligible paths', () => {
  const selectedFiles = [
    { fileName: 'A.pdf', relativePath: 'docs/A.pdf' },
    { fileName: 'B.pdf', relativePath: 'docs/B.pdf' },
  ]

  const filePaths = sanitizeSuggestionFilePaths(
    ['docs/A.pdf', 'docs/Missing.pdf', 'docs/A.pdf'],
    {
      eligibleFileContexts: selectedFiles,
    },
  )

  assert.deepEqual(filePaths, ['docs/A.pdf'])
})

test('selected-file suggestions return empty paths when no valid paths return', () => {
  const selectedFiles = [
    { fileName: 'A.pdf', relativePath: 'docs/A.pdf' },
    { fileName: 'B.pdf', relativePath: 'docs/B.pdf' },
  ]

  const filePaths = sanitizeSuggestionFilePaths(['A.pdf', 'docs/Missing.pdf'], {
    eligibleFileContexts: selectedFiles,
  })

  assert.deepEqual(filePaths, [])
})

test('ambient suggestions may return empty file paths', () => {
  const workspaceFiles = [
    { fileName: 'Project Brief.pdf', relativePath: 'Project Brief.pdf' },
  ]

  const filePaths = sanitizeSuggestionFilePaths([], {
    eligibleFileContexts: workspaceFiles,
  })

  assert.deepEqual(filePaths, [])
})

test('ambient suggestions drop invalid file paths without fallback', () => {
  const workspaceFiles = [
    { fileName: 'Project Brief.pdf', relativePath: 'Project Brief.pdf' },
  ]

  const filePaths = sanitizeSuggestionFilePaths(
    ['Brief.pdf', 'Project Brief.pdf', 'missing.pdf'],
    {
      eligibleFileContexts: workspaceFiles,
    },
  )

  assert.deepEqual(filePaths, ['Project Brief.pdf'])
})
