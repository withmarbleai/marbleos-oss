import assert from 'node:assert/strict'
import test from 'node:test'

import {
  resolveAssistantWorkspaceHref,
  resolveWorkspaceArtifactHref,
} from '../../src/components/markdown-preview-utils.ts'

test('resolves invalid absolute artifact hrefs by emitted artifact suffix', () => {
  assert.equal(
    resolveWorkspaceArtifactHref(
      '/Users/example/Documents/MarbleOS/Workspaces/Fihdb%20customres%20for;rufcg/marble-output/6aad250d-6a43-4f5d-b4c5-b06a2bc991e7/document.pdf',
      'document.pdf',
      [
        'marble-output/6aad250d-6a43-4f5d-b4c5-b06a2bc991e7/document.pdf',
        'marble-output/6aad250d-6a43-4f5d-b4c5-b06a2bc991e7/graphic.svg',
      ],
    ),
    'marble-output/6aad250d-6a43-4f5d-b4c5-b06a2bc991e7/document.pdf',
  )
})

test('resolves short artifact link text when filename is unique', () => {
  assert.equal(
    resolveWorkspaceArtifactHref(
      'not-a-real-workspace-path/graphic.svg',
      'graphic.svg',
      [
        'marble-output/6aad250d-6a43-4f5d-b4c5-b06a2bc991e7/document.pdf',
        'marble-output/6aad250d-6a43-4f5d-b4c5-b06a2bc991e7/graphic.svg',
      ],
    ),
    'marble-output/6aad250d-6a43-4f5d-b4c5-b06a2bc991e7/graphic.svg',
  )
})

test('does not guess when artifact filenames are ambiguous', () => {
  assert.equal(
    resolveWorkspaceArtifactHref(
      'graphic.svg',
      'graphic.svg',
      [
        'marble-output/run-a/graphic.svg',
        'marble-output/run-b/graphic.svg',
      ],
    ),
    null,
  )
})

test('assistant links prefer emitted artifacts over workspace-root guesses', () => {
  assert.equal(
    resolveAssistantWorkspaceHref(
      'vendor-report.pdf',
      'vendor-report.pdf',
      ['marble-output/vendor-report.pdf'],
      'C:\\Users\\werty\\vendor research',
    ),
    'marble-output/vendor-report.pdf',
  )
})

test('assistant links still resolve normal workspace-root files', () => {
  assert.equal(
    resolveAssistantWorkspaceHref(
      'source-notes.md',
      'source-notes.md',
      ['marble-output/vendor-report.pdf'],
      '/Users/example/vendor-research',
    ),
    'source-notes.md',
  )
})
