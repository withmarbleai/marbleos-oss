import assert from 'node:assert/strict'
import test from 'node:test'

import {
  compareAppUpdateVersions,
  getAppUpdateFeedFileName,
  normalizeAppUpdateUrl,
  normalizeAppUpdateVersion,
  parseAppUpdateConfigUrl,
  parseAppUpdateFeedVersion,
  resolveActionableAppUpdateVersion,
  resolveDownloadedAppUpdateCacheAction,
} from '../../electron/app-update-state.mjs'

test('resolves the updater feed metadata file for supported platforms', () => {
  assert.equal(getAppUpdateFeedFileName('darwin', 'arm64'), 'latest-arm64-mac.yml')
  assert.equal(getAppUpdateFeedFileName('darwin', 'x64'), 'latest-x64-mac.yml')
  assert.throws(() => getAppUpdateFeedFileName('darwin', 'ia32'), /Unsupported/)
  assert.equal(getAppUpdateFeedFileName('win32', 'x64'), 'latest.yml')
  assert.equal(getAppUpdateFeedFileName('linux', 'x64'), null)
})

test('normalizes app update versions from updater metadata', () => {
  assert.equal(normalizeAppUpdateVersion(' 0.0.150 '), '0.0.150')
  assert.equal(normalizeAppUpdateVersion(null), '')
  assert.equal(normalizeAppUpdateVersion(150), '')
})

test('compares numeric app update versions', () => {
  assert.equal(compareAppUpdateVersions('0.0.151', '0.0.150'), 1)
  assert.equal(compareAppUpdateVersions('0.0.150', '0.0.151'), -1)
  assert.equal(compareAppUpdateVersions('0.0.150', '0.0.150'), 0)
  assert.equal(compareAppUpdateVersions('0.0.150', '0.0.150.0'), 0)
  assert.equal(compareAppUpdateVersions('0.0.150-beta', '0.0.150'), null)
})

test('normalizes updater feed urls from updater config', () => {
  assert.equal(
    normalizeAppUpdateUrl(' http://127.0.0.1:60847/ '),
    'http://127.0.0.1:60847/',
  )
  assert.equal(normalizeAppUpdateUrl('Deprecated. Do not use it.'), '')
  assert.equal(normalizeAppUpdateUrl(null), '')
})

test('parses the updater server url from app-update.yml', () => {
  assert.equal(
    parseAppUpdateConfigUrl(`provider: generic
url: http://127.0.0.1:60847/
useMultipleRangeRequest: false
updaterCacheDirName: marbleos-updater
`),
    'http://127.0.0.1:60847/',
  )
  assert.equal(parseAppUpdateConfigUrl('provider: generic\n'), '')
})

test('parses the top-level version from updater feed metadata', () => {
  assert.equal(
    parseAppUpdateFeedVersion(`version: 0.0.150
files:
  - url: MarbleOS-0.0.150-universal-mac.zip
`),
    '0.0.150',
  )
  assert.equal(parseAppUpdateFeedVersion("version: '0.0.151'\n"), '0.0.151')
  assert.equal(parseAppUpdateFeedVersion('path: MarbleOS.zip\n'), '')
})

test('requires updater metadata to name a different target version', () => {
  assert.equal(
    resolveActionableAppUpdateVersion({ version: '0.0.150' }, '0.0.149'),
    '0.0.150',
  )
  assert.equal(
    resolveActionableAppUpdateVersion({ version: '0.0.148' }, '0.0.149'),
    null,
  )
  assert.equal(
    resolveActionableAppUpdateVersion(
      { version: '0.0.148' },
      '0.0.149',
      { allowDowngrade: true },
    ),
    '0.0.148',
  )
  assert.equal(
    resolveActionableAppUpdateVersion({ version: ' 0.0.149 ' }, '0.0.149'),
    null,
  )
  assert.equal(resolveActionableAppUpdateVersion({}, '0.0.149'), null)
})

test('reconciles downloaded update cache with the actionable feed target', () => {
  assert.deepEqual(
    resolveDownloadedAppUpdateCacheAction({
      downloadedVersion: '0.0.150',
      targetVersion: '0.0.150',
    }),
    { type: 'keep', version: '0.0.150' },
  )
  assert.deepEqual(
    resolveDownloadedAppUpdateCacheAction({
      downloadedVersion: '0.0.150',
      targetVersion: '0.0.151',
    }),
    { type: 'refresh', version: '0.0.151' },
  )
  assert.deepEqual(
    resolveDownloadedAppUpdateCacheAction({
      downloadedVersion: '0.0.152',
      targetVersion: '0.0.150',
    }),
    { type: 'refresh', version: '0.0.150' },
  )
  assert.deepEqual(
    resolveDownloadedAppUpdateCacheAction({
      downloadedVersion: '0.0.150',
      targetVersion: null,
    }),
    { type: 'keep', version: '0.0.150' },
  )
  assert.deepEqual(
    resolveDownloadedAppUpdateCacheAction({
      downloadedVersion: null,
      targetVersion: '0.0.151',
    }),
    { type: 'idle', version: null },
  )
})
