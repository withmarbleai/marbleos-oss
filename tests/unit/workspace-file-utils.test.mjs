import assert from 'node:assert/strict'
import test from 'node:test'

import {
  isIgnoredName,
  isIgnoredWorkspacePath,
  isMissingFileErrorForPath,
} from '../../electron/workspace-file-utils.mjs'

test('ignores hidden workspace entries', () => {
  for (const name of ['.git', '.DS_Store']) {
    assert.equal(isIgnoredName(name), true, name)
  }
})

test('ignores generated workspace directories', () => {
  for (const name of [
    'node_modules',
    '__pycache__',
    'marble.egg-info',
  ]) {
    assert.equal(isIgnoredName(name, true), true, name)
  }
})

test('keeps user files even when their names match generated directories', () => {
  for (const name of [
    'build',
    'target',
    'coverage',
    '__pycache__',
    'marble.egg-info',
    'node_modules',
    'dist',
    'report.webp',
    'results.parquet',
  ]) {
    assert.equal(isIgnoredName(name), false, name)
  }
})

test('keeps ordinary directories with ambiguous generated-output names', () => {
  for (const name of ['build', 'coverage', 'dist', 'target']) {
    assert.equal(isIgnoredName(name, true), false, name)
  }
})

test('ignores generated directories only inside the selected workspace', () => {
  const workspaceRoot = '/tmp/build/project'

  assert.equal(isIgnoredWorkspacePath(workspaceRoot, workspaceRoot, true), false)
  assert.equal(
    isIgnoredWorkspacePath(workspaceRoot, `${workspaceRoot}/src/index.js`, false),
    false,
  )
  assert.equal(
    isIgnoredWorkspacePath(workspaceRoot, `${workspaceRoot}/node_modules`, true),
    true,
  )
  assert.equal(
    isIgnoredWorkspacePath(
      workspaceRoot,
      `${workspaceRoot}/node_modules/package/index.js`,
      false,
    ),
    true,
  )
  assert.equal(
    isIgnoredWorkspacePath(workspaceRoot, `${workspaceRoot}/build`, false),
    false,
  )
})

test('matches Windows-normalized watcher paths', () => {
  assert.equal(
    isIgnoredWorkspacePath(
      'C:\\Users\\marble\\project',
      'C:/Users/marble/project/node_modules/package/index.js',
      false,
    ),
    true,
  )
})

test('keeps backslashes inside POSIX filenames', () => {
  assert.equal(
    isIgnoredWorkspacePath(
      '/tmp/marble-project',
      '/tmp/marble-project/target\\report.txt',
      false,
    ),
    false,
  )
})

test('matches ENOENT only for the requested file path', () => {
  const requestedPath = '/tmp/marble-workspace/report.txt'

  assert.equal(
    isMissingFileErrorForPath(
      Object.assign(new Error('File is missing.'), {
        code: 'ENOENT',
        path: requestedPath,
      }),
      requestedPath,
    ),
    true,
  )
  assert.equal(
    isMissingFileErrorForPath(
      Object.assign(new Error('A converter is missing.'), {
        code: 'ENOENT',
        path: '/usr/local/bin/libreoffice',
      }),
      requestedPath,
    ),
    false,
  )
  assert.equal(
    isMissingFileErrorForPath(
      Object.assign(new Error('File cannot be read.'), {
        code: 'EACCES',
        path: requestedPath,
      }),
      requestedPath,
    ),
    false,
  )
})
