import assert from 'node:assert/strict'
import test from 'node:test'

import {
  getThreadAppIdParts,
  normalizeThreadAppId,
  resolveThreadAppGroups,
  resolveThreadAppItemId,
} from '../../src/lib/sidebar-thread-apps.ts'

test('normalizes file-contextualized thread app ids to app ids', () => {
  assert.equal(
    normalizeThreadAppId('__builtin_sheets+reddit::prospects.csv'),
    '__builtin_sheets+reddit',
  )
})

test('dedupes thread app id parts in stored order', () => {
  assert.deepEqual(
    getThreadAppIdParts('__builtin_sheets+reddit+__builtin_sheets'),
    ['__builtin_sheets', 'reddit'],
  )
})

test('resolves badges for composite and file-contextualized thread ids', () => {
  const sheets = { id: '__builtin_sheets', name: 'Sheets' }
  const reddit = { id: 'reddit', name: 'Reddit' }
  const groupsById = new Map([
    [sheets.id, sheets],
    [reddit.id, reddit],
  ])

  const groups = resolveThreadAppGroups(
    '__builtin_sheets+reddit::prospects.csv',
    groupsById,
  )

  assert.deepEqual(groups, [sheets, reddit])
  assert.equal(
    resolveThreadAppItemId('__builtin_sheets+reddit::prospects.csv', groupsById),
    '__builtin_sheets+reddit',
  )
})

test('resolves the retired Google Search id as native web search', () => {
  const webSearch = { id: '__builtin_web_search', name: 'Google Search' }
  const groupsById = new Map([[webSearch.id, webSearch]])

  assert.deepEqual(
    getThreadAppIdParts('curated_app_google_search_results'),
    ['__builtin_web_search'],
  )
  assert.deepEqual(
    resolveThreadAppGroups('curated_app_google_search_results', groupsById),
    [webSearch],
  )
  assert.equal(
    resolveThreadAppItemId('curated_app_google_search_results', groupsById),
    '__builtin_web_search',
  )
})

test('does not invent an active app id when part of a composite is unknown', () => {
  const groupsById = new Map([['reddit', { id: 'reddit', name: 'Reddit' }]])

  assert.deepEqual(
    resolveThreadAppGroups('reddit+missing_app', groupsById),
    [{ id: 'reddit', name: 'Reddit' }],
  )
  assert.equal(resolveThreadAppItemId('reddit+missing_app', groupsById), null)
})
