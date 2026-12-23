import assert from 'node:assert/strict'
import test from 'node:test'

import {
  CLASSIC_TASK_STORAGE_UNAVAILABLE_MESSAGE,
  isClassicTaskStorageReady,
  loadClassicTaskRunsFromSqlite,
} from '../../src/lib/classic-task-storage.ts'

test('Classic loads task runs through the shared SQLite state API', async () => {
  const calls = []
  const runs = [
    {
      id: 'classic-run-1',
      threadRootId: 'classic-thread-1',
      prompt: 'QA_SENTINEL_CLASSIC_SQLITE_LOAD',
      createdAt: '2026-08-05T12:00:00.000Z',
      status: 'completed',
      events: [],
    },
  ]

  const loadedRuns = await loadClassicTaskRunsFromSqlite(
    '/tmp/classic-workspace',
    async (input) => {
      calls.push(input)
      return {
        state: {
          version: 1,
          runs,
          taskCards: [],
          updatedAt: '2026-08-05T12:00:01.000Z',
        },
      }
    },
  )

  assert.deepEqual(calls, [{ workspaceRoot: '/tmp/classic-workspace' }])
  assert.deepEqual(loadedRuns, runs)
})

test('Classic stays unavailable when SQLite initialization fails', async () => {
  const sqliteError = new Error('schema 18 migration failed')

  await assert.rejects(
    () =>
      loadClassicTaskRunsFromSqlite('/tmp/classic-workspace', async () => {
        throw sqliteError
      }),
    sqliteError,
  )

  assert.equal(
    isClassicTaskStorageReady(
      {
        workspaceRoot: '/tmp/classic-workspace',
        status: 'error',
        errorMessage: CLASSIC_TASK_STORAGE_UNAVAILABLE_MESSAGE,
      },
      '/tmp/classic-workspace',
    ),
    false,
  )
  assert.match(CLASSIC_TASK_STORAGE_UNAVAILABLE_MESSAGE, /controls are disabled/)
})
