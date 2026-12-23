import assert from 'node:assert/strict'
import test from 'node:test'

import {
  filterAmbientWorkspaceFilesForIdeas,
  isGeneratedArtifactWorkspacePath,
} from '../../src/lib/workspace-idea-context.ts'

test('detects generated artifact workspace paths', () => {
  assert.equal(isGeneratedArtifactWorkspacePath('marble-output/report.pdf'), true)
  assert.equal(
    isGeneratedArtifactWorkspacePath('client/marble-output/report.pdf'),
    true,
  )
  assert.equal(isGeneratedArtifactWorkspacePath('source/report.pdf'), false)
  assert.equal(isGeneratedArtifactWorkspacePath('client/marble-output-notes.md'), false)
})

test('filters generated artifacts from ambient idea workspace files', () => {
  const filtered = filterAmbientWorkspaceFilesForIdeas([
    { relativePath: 'source/brief.md' },
    { relativePath: 'marble-output/report.pdf' },
    { relativePath: 'client/marble-output/chart.png' },
  ])

  assert.deepEqual(
    filtered.map((entry) => entry.relativePath),
    ['source/brief.md'],
  )
})
