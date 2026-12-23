import assert from 'node:assert/strict'
import test from 'node:test'

import {
  createManagedComposioOperationQueue,
} from '../../electron/managed-composio-operation-queue.mjs'

test('reuses one overlapping Composio synchronization', async () => {
  const operations = createManagedComposioOperationQueue()
  let releaseSync
  let syncCalls = 0
  const syncGate = new Promise((resolve) => {
    releaseSync = resolve
  })

  const first = operations.sync(async () => {
    syncCalls += 1
    await syncGate
    return 'synced'
  })
  const second = operations.sync(async () => {
    syncCalls += 1
    return 'duplicate'
  })

  assert.equal(first, second)
  releaseSync()
  assert.equal(await first, 'synced')
  assert.equal(syncCalls, 1)
})

test('runs another synchronization after a queued mutation', async () => {
  const operations = createManagedComposioOperationQueue()
  const events = []
  let releaseFirstSync
  const firstSyncGate = new Promise((resolve) => {
    releaseFirstSync = resolve
  })

  const first = operations.sync(async () => {
    await firstSyncGate
    events.push('first-sync')
  })
  const mutation = operations.mutate(async () => {
    events.push('mutation')
  })
  const second = operations.sync(async () => {
    events.push('second-sync')
  })

  assert.notEqual(first, second)
  releaseFirstSync()
  await Promise.all([first, mutation, second])
  assert.deepEqual(events, ['first-sync', 'mutation', 'second-sync'])
})
