import assert from 'node:assert/strict'
import test from 'node:test'

import {
  TASK_OUTPUT_TMP_DIRECTORY,
  buildTaskOutputDirectoryRelativePath,
  buildTaskOutputFolderName,
  buildTaskTmpDirectoryRelativePath,
  getVisibleMarbleOutputPath,
  isDirectMarbleOutputChildPath,
  isDirectTaskOutputFilePath,
  isPathInsideAnyTaskTmpDirectory,
  isPathInsideTaskOutputDirectory,
  isPathInsideTaskTmpDirectory,
  isTaskOutputNestedPath,
  normalizeTaskOutputDirectoryRelativePath,
  normalizeTaskOutputFolderName,
} from '../../shared/marble-output-paths.js'

test('task output folder names are stable friendly slugs', () => {
  assert.equal(
    normalizeTaskOutputFolderName('Kooser Relocation Coordination.pdf'),
    'kooser-relocation-coordination',
  )
  assert.equal(
    buildTaskOutputFolderName({
      outputFolderName: 'Client Report',
      label: 'Ignored Label',
    }),
    'client-report',
  )
  assert.equal(
    buildTaskOutputDirectoryRelativePath({
      label: 'Kooser Relocation Coordination',
    }),
    'marble-output/kooser-relocation-coordination',
  )
})

test('task output directories only accept one marble-output child folder', () => {
  assert.equal(
    normalizeTaskOutputDirectoryRelativePath('marble-output/Client Report/final.pdf'),
    'marble-output/client-report',
  )
  assert.equal(normalizeTaskOutputDirectoryRelativePath('reports/client'), '')
  assert.equal(
    isPathInsideTaskOutputDirectory(
      'marble-output/client-report/final.pdf',
      'marble-output/client-report',
    ),
    true,
  )
  assert.equal(
    isPathInsideTaskOutputDirectory(
      'marble-output/other-report/final.pdf',
      'marble-output/client-report',
    ),
    false,
  )
})

test('visible marble-output paths hide the task folder layer', () => {
  assert.equal(
    getVisibleMarbleOutputPath('marble-output/client-report/final.pdf'),
    'marble-output/final.pdf',
  )
  assert.equal(
    getVisibleMarbleOutputPath('marble-output/client-report/charts/final.png'),
    'marble-output/charts/final.png',
  )
  assert.equal(isDirectMarbleOutputChildPath('marble-output/client-report'), true)
  assert.equal(isDirectMarbleOutputChildPath('marble-output/client-report/final.pdf'), false)
  assert.equal(isDirectTaskOutputFilePath('marble-output/client-report/final.pdf'), true)
  assert.equal(isDirectTaskOutputFilePath('marble-output/client-report/rendered/page-1.png'), false)
  assert.equal(isDirectTaskOutputFilePath('marble-output/root-note.md'), false)
  assert.equal(isDirectTaskOutputFilePath('marble-output/client-report/.tmp'), false)
  assert.equal(isTaskOutputNestedPath('marble-output/client-report/rendered'), true)
  assert.equal(isTaskOutputNestedPath('marble-output/client-report/final.pdf'), true)
  assert.equal(isTaskOutputNestedPath('marble-output/root-note.md'), false)
  assert.equal(isTaskOutputNestedPath('marble-output/client-report'), false)
})

test('task tmp paths are normalized under each task output folder', () => {
  assert.equal(TASK_OUTPUT_TMP_DIRECTORY, '.tmp')
  assert.equal(
    buildTaskTmpDirectoryRelativePath('marble-output/Client Report/final.pdf'),
    'marble-output/client-report/.tmp',
  )
  assert.equal(
    isPathInsideTaskTmpDirectory(
      'marble-output/client-report/.tmp/source.html',
      'marble-output/client-report',
    ),
    true,
  )
  assert.equal(
    isPathInsideTaskTmpDirectory(
      'marble-output/client-report/final.pdf',
      'marble-output/client-report',
    ),
    false,
  )
  assert.equal(
    isPathInsideAnyTaskTmpDirectory('marble-output/client-report/.tmp/source.css'),
    true,
  )
  assert.equal(
    isPathInsideAnyTaskTmpDirectory('marble-output/.tmp/source.css'),
    false,
  )
})
