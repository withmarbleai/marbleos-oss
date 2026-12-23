import fsp from 'node:fs/promises'
import path from 'node:path'

export const LOG_TOTAL_LIMIT_BYTES = 10 * 1024 * 1024
export const LOG_TOTAL_TARGET_BYTES = 8 * 1024 * 1024
export const FLAT_LOG_ROTATE_BYTES = 2 * 1024 * 1024
export const LOG_CLEANUP_INTERVAL_MS = 15 * 60 * 1000
export const RECENT_LOG_ENTRY_GRACE_MS = 10 * 1000

let lastCleanupStartedAtMs = 0
let cleanupInFlight = null
let cleanupPending = false

async function pathStats(targetPath) {
  try {
    return await fsp.stat(targetPath)
  } catch {
    return null
  }
}

async function removePath(targetPath, stats) {
  if (stats?.isDirectory()) {
    await fsp.rm(targetPath, { recursive: true, force: true })
    return
  }

  await fsp.rm(targetPath, { force: true })
}

async function getPathSizeBytes(targetPath, stats = null) {
  const targetStats = stats ?? (await pathStats(targetPath))
  if (!targetStats) {
    return 0
  }

  if (!targetStats.isDirectory()) {
    return targetStats.size
  }

  const entries = await fsp.readdir(targetPath, { withFileTypes: true }).catch(() => [])
  const sizes = await Promise.all(
    entries.map((entry) => getPathSizeBytes(path.join(targetPath, entry.name))),
  )
  return sizes.reduce((total, size) => total + size, 0)
}

async function listCleanupCandidates(logsDirectory) {
  const candidates = []

  const codexRunsDirectory = path.join(logsDirectory, 'codex-runs')
  const runEntries = await fsp.readdir(codexRunsDirectory, { withFileTypes: true }).catch(() => [])
  for (const entry of runEntries) {
    const isRunLog = entry.name.endsWith('.jsonl') || entry.name.endsWith('.jsonl.1')
    if (!entry.isFile() || !isRunLog) {
      continue
    }

    const filePath = path.join(codexRunsDirectory, entry.name)
    const stats = await pathStats(filePath)
    if (stats) {
      candidates.push({
        path: filePath,
        stats,
        mtimeMs: stats.mtimeMs,
        kind: 'codex-run',
      })
    }
  }

  const auditDirectory = path.join(logsDirectory, 'workflow-llm-audit')
  const auditEntries = await fsp.readdir(auditDirectory, { withFileTypes: true }).catch(() => [])
  for (const entry of auditEntries) {
    if (!entry.isDirectory()) {
      continue
    }

    const directoryPath = path.join(auditDirectory, entry.name)
    const stats = await pathStats(directoryPath)
    if (stats) {
      candidates.push({
        path: directoryPath,
        stats,
        mtimeMs: stats.mtimeMs,
        kind: 'workflow-audit',
      })
    }
  }

  const rootEntries = await fsp.readdir(logsDirectory, { withFileTypes: true }).catch(() => [])
  for (const entry of rootEntries) {
    if (!entry.isFile() || !entry.name.endsWith('.log.1')) {
      continue
    }

    const filePath = path.join(logsDirectory, entry.name)
    const stats = await pathStats(filePath)
    if (stats) {
      candidates.push({
        path: filePath,
        stats,
        mtimeMs: stats.mtimeMs,
        kind: 'flat-backup',
      })
    }
  }

  return candidates.sort((left, right) => left.mtimeMs - right.mtimeMs)
}

export async function appendBoundedLogLine(filePath, line, options = {}) {
  const maxBytes = options.maxBytes ?? FLAT_LOG_ROTATE_BYTES

  await fsp.mkdir(path.dirname(filePath), { recursive: true })

  const stats = Number.isFinite(maxBytes) ? await pathStats(filePath) : null
  if (stats && stats.size > 0 && stats.size + Buffer.byteLength(line, 'utf8') > maxBytes) {
    const backupPath = `${filePath}.1`
    await fsp.rm(backupPath, { force: true }).catch(() => {})
    await fsp.rename(filePath, backupPath).catch(() => {})
  }

  await fsp.appendFile(filePath, line, 'utf8')
}

export async function cleanupLogsDirectory(logsDirectory, options = {}) {
  const totalLimitBytes = options.totalLimitBytes ?? LOG_TOTAL_LIMIT_BYTES
  const targetBytes = options.targetBytes ?? LOG_TOTAL_TARGET_BYTES
  const graceMs = options.recentEntryGraceMs ?? RECENT_LOG_ENTRY_GRACE_MS
  const nowMs = options.nowMs ?? Date.now()

  let totalBytes = await getPathSizeBytes(logsDirectory)
  if (totalBytes <= totalLimitBytes) {
    return { deleted: [], totalBytes, cleaned: false }
  }

  const deleted = []
  const candidates = await listCleanupCandidates(logsDirectory)
  for (const candidate of candidates) {
    if (totalBytes <= targetBytes) {
      break
    }

    if (options.protectedPaths?.has(candidate.path) || nowMs - candidate.mtimeMs < graceMs) {
      continue
    }

    const sizeBytes = await getPathSizeBytes(candidate.path, candidate.stats)
    await removePath(candidate.path, candidate.stats)
    totalBytes = Math.max(0, totalBytes - sizeBytes)
    deleted.push({ path: candidate.path, kind: candidate.kind, sizeBytes })
  }

  return { deleted, totalBytes, cleaned: deleted.length > 0 }
}

export function scheduleLogCleanup(logsDirectory, options = {}) {
  const nowMs = options.nowMs ?? Date.now()
  const intervalMs = options.intervalMs ?? LOG_CLEANUP_INTERVAL_MS
  const force = options.force === true

  if (!force && nowMs - lastCleanupStartedAtMs < intervalMs) {
    return cleanupInFlight ?? Promise.resolve(null)
  }

  if (cleanupInFlight) {
    cleanupPending = true
    return cleanupInFlight
  }

  lastCleanupStartedAtMs = nowMs
  cleanupInFlight = cleanupLogsDirectory(logsDirectory, options)
    .catch(() => null)
    .finally(() => {
      cleanupInFlight = null
      if (cleanupPending) {
        cleanupPending = false
        void scheduleLogCleanup(logsDirectory, { ...options, force: true })
      }
    })

  return cleanupInFlight
}

export function resetLogCleanupSchedulerForTests() {
  lastCleanupStartedAtMs = 0
  cleanupInFlight = null
  cleanupPending = false
}
