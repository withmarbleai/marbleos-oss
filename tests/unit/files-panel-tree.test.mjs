import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildTree,
  buildVisibleBreadcrumbs,
  getVisibleChildrenAtPath,
} from '../../src/components/files-panel-tree.ts'

function entry(relativePath, type = 'file') {
  const name = relativePath.split('/').pop()
  return {
    name,
    relativePath,
    absolutePath: `/workspace/${relativePath}`,
    type,
    size: 1,
    modifiedAt: '2026-05-27T00:00:00.000Z',
  }
}

test('marble-output tree display shows only direct task output files', () => {
  const tree = buildTree([
    entry('marble-output', 'directory'),
    entry('marble-output/client-report', 'directory'),
    entry('marble-output/client-report/.tmp', 'directory'),
    entry('marble-output/client-report/.tmp/source.html'),
    entry('marble-output/client-report/.tmp/source.css'),
    entry('marble-output/client-report/final.pdf'),
    entry('marble-output/client-report/charts', 'directory'),
    entry('marble-output/client-report/charts/chart.png'),
    entry('marble-output/vendor-list', 'directory'),
    entry('marble-output/vendor-list/vendors.csv'),
    entry('marble-output/root-note.md'),
  ])

  const visibleChildren = getVisibleChildrenAtPath(tree, 'marble-output')

  assert.deepEqual(
    visibleChildren.map((node) => [node.name, node.path, node.type]),
    [
      ['final.pdf', 'marble-output/client-report/final.pdf', 'file'],
      ['vendors.csv', 'marble-output/vendor-list/vendors.csv', 'file'],
    ],
  )
})

test('marble-output breadcrumbs skip the hidden task folder', () => {
  assert.deepEqual(
    buildVisibleBreadcrumbs('Root', 'marble-output/client-report/charts'),
    [
      { label: 'Root', path: null },
      { label: 'marble-output', path: 'marble-output' },
      { label: 'charts', path: 'marble-output/client-report/charts' },
    ],
  )
})
