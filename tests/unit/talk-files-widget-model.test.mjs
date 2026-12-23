import assert from 'node:assert/strict'
import test from 'node:test'

import {
  getTalkFilesWidgetEntries,
  getTalkFilesWidgetParentFolderPath,
} from '../../src/components/talk-mode/widgets/files-widget-model.ts'

function entry(relativePath, type = 'file', modifiedAt = '2026-05-27T00:00:00.000Z') {
  const name = relativePath.split('/').pop()
  return {
    name,
    relativePath,
    absolutePath: `/workspace/${relativePath}`,
    type,
    size: 1,
    modifiedAt,
  }
}

test('talk files widget shows only direct task output files at marble-output', () => {
  const files = [
    entry('marble-output', 'directory'),
    entry('marble-output/client-report', 'directory'),
    entry('marble-output/client-report/.tmp', 'directory'),
    entry('marble-output/client-report/.tmp/source.html'),
    entry('marble-output/client-report/final.pdf'),
    entry('marble-output/client-report/rendered', 'directory'),
    entry('marble-output/client-report/rendered/page-1.png'),
    entry('marble-output/vendor-list', 'directory'),
    entry('marble-output/vendor-list/vendors.csv'),
    entry('marble-output/root-note.md'),
  ]

  const visibleEntries = getTalkFilesWidgetEntries(files, 'marble-output')

  assert.deepEqual(
    visibleEntries.map((node) => [node.name, node.relativePath, node.type]),
    [
      ['final.pdf', 'marble-output/client-report/final.pdf', 'file'],
      ['vendors.csv', 'marble-output/vendor-list/vendors.csv', 'file'],
    ],
  )
})

test('talk files widget redirects hidden task output paths to marble-output', () => {
  assert.equal(
    getTalkFilesWidgetParentFolderPath('marble-output/client-report/rendered'),
    'marble-output',
  )

  const files = [
    entry('marble-output/client-report/final.pdf'),
    entry('marble-output/client-report/rendered', 'directory'),
    entry('marble-output/client-report/rendered/page-1.png'),
  ]

  assert.deepEqual(
    getTalkFilesWidgetEntries(files, 'marble-output/client-report/rendered').map(
      (node) => node.relativePath,
    ),
    ['marble-output/client-report/final.pdf'],
  )
})
