import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import {
  appendBoundedLogLine,
  cleanupLogsDirectory,
  resetLogCleanupSchedulerForTests,
} from '../../electron/log-cleanup.mjs'

async function withTempLogs(fn) {
  const logsDirectory = await fsp.mkdtemp(path.join(os.tmpdir(), 'marbleos-logs-'))
  resetLogCleanupSchedulerForTests()
  try {
    await fn(logsDirectory)
  } finally {
    await fsp.rm(logsDirectory, { recursive: true, force: true })
    resetLogCleanupSchedulerForTests()
  }
}

async function writeSizedFile(filePath, sizeBytes, fill = 'x') {
  await fsp.mkdir(path.dirname(filePath), { recursive: true })
  await fsp.writeFile(filePath, Buffer.alloc(sizeBytes, fill))
}

async function setMtime(targetPath, ageMs) {
  const when = new Date(Date.now() - ageMs)
  await fsp.utimes(targetPath, when, when)
}

async function pathExists(targetPath) {
  try {
    await fsp.access(targetPath)
    return true
  } catch {
    return false
  }
}

test('bounded append rotates a flat log before it exceeds the limit', async () => {
  await withTempLogs(async (logsDirectory) => {
    const logPath = path.join(logsDirectory, 'main.log')
    await fsp.writeFile(logPath, '1234567890', 'utf8')

    await appendBoundedLogLine(logPath, 'next\n', { maxBytes: 10 })

    assert.equal(await fsp.readFile(`${logPath}.1`, 'utf8'), '1234567890')
    assert.equal(await fsp.readFile(logPath, 'utf8'), 'next\n')
  })
})

test('bounded append keeps one rotated backup per flat log', async () => {
  await withTempLogs(async (logsDirectory) => {
    const logPath = path.join(logsDirectory, 'renderer.log')
    await fsp.writeFile(logPath, 'current', 'utf8')
    await fsp.writeFile(`${logPath}.1`, 'older-backup', 'utf8')

    await appendBoundedLogLine(logPath, 'new\n', { maxBytes: 5 })

    assert.equal(await fsp.readFile(`${logPath}.1`, 'utf8'), 'current')
    assert.equal(await fsp.readFile(logPath, 'utf8'), 'new\n')
  })
})

test('cleanup prunes old codex run logs before newer run logs', async () => {
  await withTempLogs(async (logsDirectory) => {
    const oldRun = path.join(logsDirectory, 'codex-runs', 'old.jsonl')
    const newRun = path.join(logsDirectory, 'codex-runs', 'new.jsonl')
    await writeSizedFile(path.join(logsDirectory, 'main.log'), 50)
    await writeSizedFile(oldRun, 90)
    await writeSizedFile(newRun, 90)
    await setMtime(oldRun, 120_000)
    await setMtime(newRun, 60_000)

    const result = await cleanupLogsDirectory(logsDirectory, {
      totalLimitBytes: 120,
      targetBytes: 140,
      recentEntryGraceMs: 0,
    })

    assert.equal(result.deleted[0].path, oldRun)
    assert.equal(await pathExists(oldRun), false)
    assert.equal(await pathExists(newRun), true)
  })
})

test('cleanup prunes old workflow audit folders as whole directories', async () => {
  await withTempLogs(async (logsDirectory) => {
    const oldAudit = path.join(logsDirectory, 'workflow-llm-audit', 'old-request')
    const newAudit = path.join(logsDirectory, 'workflow-llm-audit', 'new-request')
    await writeSizedFile(path.join(logsDirectory, 'workflow-llm.log'), 50)
    await writeSizedFile(path.join(oldAudit, 'request.json'), 90)
    await writeSizedFile(path.join(newAudit, 'request.json'), 90)
    await setMtime(oldAudit, 120_000)
    await setMtime(newAudit, 60_000)

    const result = await cleanupLogsDirectory(logsDirectory, {
      totalLimitBytes: 120,
      targetBytes: 140,
      recentEntryGraceMs: 0,
    })

    assert.equal(result.deleted[0].path, oldAudit)
    assert.equal(await pathExists(oldAudit), false)
    assert.equal(await pathExists(newAudit), true)
  })
})

test('cleanup skips very recent run and audit entries', async () => {
  await withTempLogs(async (logsDirectory) => {
    const oldRun = path.join(logsDirectory, 'codex-runs', 'old.jsonl')
    const recentRun = path.join(logsDirectory, 'codex-runs', 'recent.jsonl')
    await writeSizedFile(path.join(logsDirectory, 'main.log'), 50)
    await writeSizedFile(oldRun, 90)
    await writeSizedFile(recentRun, 90)
    await setMtime(oldRun, 120_000)
    await setMtime(recentRun, 1_000)

    const result = await cleanupLogsDirectory(logsDirectory, {
      totalLimitBytes: 120,
      targetBytes: 80,
      recentEntryGraceMs: 10_000,
    })

    assert.deepEqual(
      result.deleted.map((entry) => entry.path),
      [oldRun],
    )
    assert.equal(await pathExists(recentRun), true)
  })
})


test('full run transcripts survive rotation and cleanup while active or queued for upload', async () => {
  await withTempLogs(async (logsDirectory) => {
    const runPath = path.join(logsDirectory, 'codex-runs', 'active.jsonl')
    const protectedPaths = new Set([runPath])
    await appendBoundedLogLine(runPath, 'first\n', { maxBytes: Infinity })
    await appendBoundedLogLine(runPath, 'last\n', { maxBytes: Infinity })
    await setMtime(runPath, 120_000)
    const options = { totalLimitBytes: 1, targetBytes: 0, recentEntryGraceMs: 0, protectedPaths }
    await cleanupLogsDirectory(logsDirectory, options)
    assert.equal(await fsp.readFile(runPath, 'utf8'), 'first\nlast\n')
    protectedPaths.delete(runPath)
    await cleanupLogsDirectory(logsDirectory, options)
    assert.equal(await pathExists(runPath), false)
  })
})
