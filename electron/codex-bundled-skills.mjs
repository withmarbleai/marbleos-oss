import { createHash, randomUUID } from 'node:crypto'
import fsp from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

export const CODEX_SYSTEM_SKILLS_DIR_NAME = '.system'
export const BUNDLED_CODEX_SKILL_MARKER_FILE_NAME =
  '.marbleos-bundled-skill.json'
const BUNDLED_SKILL_SYNC_TEST_DELAY_ENV_VAR = 'MARBLEOS_E2E_BUNDLED_SKILL_SYNC_DELAY_MS'
const BUNDLED_SKILL_MARKER_VERSION = 1

export function getCodexSystemSkillsRoot(codexHomePath) {
  return path.join(codexHomePath, 'skills', CODEX_SYSTEM_SKILLS_DIR_NAME)
}

export function getBundledCodexSkillTargetPath(codexHomePath, skillName) {
  return path.join(getCodexSystemSkillsRoot(codexHomePath), skillName)
}

export function getLegacyBundledCodexSkillPath(codexHomePath, skillName) {
  return path.join(codexHomePath, 'skills', skillName)
}

export function getBundledCodexSkillMarkerPath(targetPath) {
  return path.join(targetPath, BUNDLED_CODEX_SKILL_MARKER_FILE_NAME)
}

const activeBundledCodexSkillSyncsByCodexHome = new Map()
const bundledCodexSkillSyncInFlightByKey = new Map()

function buildBundledCodexSkillsEnsureKey({ codexHomePath }) {
  return path.resolve(codexHomePath)
}

function normalizeBundledSkillNamesForSyncKey(skillNames) {
  return Array.isArray(skillNames) ? [...skillNames].sort() : []
}

function buildBundledCodexSkillsInFlightKey({ codexHomePath, sourceRoot, skillNames }) {
  return JSON.stringify({
    codexHomePath: path.resolve(codexHomePath),
    sourceRoot: path.resolve(sourceRoot),
    skillNames: normalizeBundledSkillNamesForSyncKey(skillNames),
  })
}

function getActiveBundledCodexSkillSyncOperationIds(ensureKey) {
  return Array.from(activeBundledCodexSkillSyncsByCodexHome.get(ensureKey) || [])
}

function addActiveBundledCodexSkillSync(ensureKey, operationId) {
  const activeOperationIds =
    activeBundledCodexSkillSyncsByCodexHome.get(ensureKey) || new Set()
  activeOperationIds.add(operationId)
  activeBundledCodexSkillSyncsByCodexHome.set(ensureKey, activeOperationIds)
}

function removeActiveBundledCodexSkillSync(ensureKey, operationId) {
  const activeOperationIds = activeBundledCodexSkillSyncsByCodexHome.get(ensureKey)
  if (!activeOperationIds) {
    return
  }

  activeOperationIds.delete(operationId)
  if (activeOperationIds.size === 0) {
    activeBundledCodexSkillSyncsByCodexHome.delete(ensureKey)
  }
}

function getBundledSkillSyncTestDelayMs() {
  const rawValue = process.env[BUNDLED_SKILL_SYNC_TEST_DELAY_ENV_VAR]
  if (typeof rawValue !== 'string' || !rawValue.trim()) {
    return 0
  }

  const delayMs = Number.parseInt(rawValue, 10)
  if (!Number.isFinite(delayMs) || delayMs <= 0) {
    return 0
  }

  return Math.min(delayMs, 1000)
}

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms))
}

async function applyBundledSkillSyncTestDelay(logDiagnostic, diagnosticBase, step) {
  const delayMs = getBundledSkillSyncTestDelayMs()
  if (delayMs <= 0) {
    return
  }

  logBundledSkillSyncDiagnostic(logDiagnostic, 'test-delay', {
    ...diagnosticBase,
    ...step,
    delayMs,
    envVar: BUNDLED_SKILL_SYNC_TEST_DELAY_ENV_VAR,
  })
  await sleep(delayMs)
}

function summarizeBundledSkillSyncError(error) {
  if (!(error instanceof Error)) {
    return { message: String(error) }
  }

  const summary = {
    name: error.name,
    message: error.message,
    code: typeof error.code === 'string' ? error.code : null,
    errno: typeof error.errno === 'number' ? error.errno : null,
    syscall: typeof error.syscall === 'string' ? error.syscall : null,
    path: typeof error.path === 'string' ? error.path : null,
    dest: typeof error.dest === 'string' ? error.dest : null,
  }

  if (error.restoreError) {
    summary.restoreError = error.restoreError
  }

  return summary
}

function logBundledSkillSyncDiagnostic(logDiagnostic, event, payload) {
  if (typeof logDiagnostic !== 'function') {
    return
  }

  try {
    logDiagnostic({ event, ...payload })
  } catch {
    // Diagnostics should not change Codex setup behavior.
  }
}

function buildBundledSkillSyncDiagnosticBase({
  options,
  ensureKey,
  operationId,
  caller,
}) {
  return {
    operationId,
    caller,
    syncKey: ensureKey,
    codexHomePath: path.resolve(options.codexHomePath),
    sourceRoot: path.resolve(options.sourceRoot),
    skillNames: Array.isArray(options.skillNames) ? [...options.skillNames] : [],
    platform: process.platform,
    pid: process.pid,
  }
}

function normalizeBundledSkillSyncCaller(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : 'unknown'
}

async function hashDirectoryContents(rootPath, options = {}) {
  const ignoredBasenames =
    options.ignoredBasenames instanceof Set ? options.ignoredBasenames : new Set()
  const hash = createHash('sha256')
  hash.update('marbleos-bundled-skill-directory-v1\0')

  async function walk(currentPath, relativePath) {
    const entries = await fsp.readdir(currentPath, { withFileTypes: true })
    entries.sort((left, right) => left.name.localeCompare(right.name))

    for (const entry of entries) {
      if (ignoredBasenames.has(entry.name)) {
        continue
      }

      const entryPath = path.join(currentPath, entry.name)
      const entryRelativePath = relativePath
        ? path.posix.join(relativePath, entry.name)
        : entry.name

      if (entry.isDirectory()) {
        hash.update(`dir\0${entryRelativePath}/\0`)
        await walk(entryPath, entryRelativePath)
        continue
      }

      if (entry.isFile()) {
        const fileContents = await fsp.readFile(entryPath)
        hash.update(`file\0${entryRelativePath}\0${fileContents.length}\0`)
        hash.update(fileContents)
        hash.update('\0')
        continue
      }

      if (entry.isSymbolicLink()) {
        const linkTarget = await fsp.readlink(entryPath)
        hash.update(`symlink\0${entryRelativePath}\0${linkTarget}\0`)
      }
    }
  }

  await walk(rootPath, '')
  return hash.digest('hex')
}

async function readBundledSkillMarker(targetPath) {
  try {
    const rawMarker = await fsp.readFile(getBundledCodexSkillMarkerPath(targetPath), 'utf8')
    return JSON.parse(rawMarker)
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
      return null
    }

    if (error instanceof SyntaxError) {
      return null
    }

    throw error
  }
}

function markerMatchesSource(marker, { skillName, sourceHash }) {
  return (
    marker &&
    marker.version === BUNDLED_SKILL_MARKER_VERSION &&
    marker.skillName === skillName &&
    marker.sourceHash === sourceHash
  )
}

async function getBundledSkillTargetStatus({ targetPath, skillName, sourceHash }) {
  const marker = await readBundledSkillMarker(targetPath)
  if (!markerMatchesSource(marker, { skillName, sourceHash })) {
    return {
      current: false,
      reason: marker ? 'marker-mismatch' : 'marker-missing',
    }
  }

  try {
    const targetHash = await hashDirectoryContents(targetPath, {
      ignoredBasenames: new Set([BUNDLED_CODEX_SKILL_MARKER_FILE_NAME]),
    })
    return {
      current: targetHash === sourceHash,
      reason: targetHash === sourceHash ? 'target-current' : 'target-hash-mismatch',
      targetHash,
    }
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return {
        current: false,
        reason: 'target-missing',
      }
    }

    throw error
  }
}

async function writeBundledSkillMarker(targetPath, { skillName, sourceHash, sourcePath }) {
  const marker = {
    version: BUNDLED_SKILL_MARKER_VERSION,
    skillName,
    sourceHash,
    sourcePath: path.resolve(sourcePath),
    installedAt: new Date().toISOString(),
  }

  await fsp.writeFile(
    getBundledCodexSkillMarkerPath(targetPath),
    `${JSON.stringify(marker, null, 2)}\n`,
    'utf8',
  )
}

async function replaceBundledSkillTargetDirectory({ targetPath, stagePath, backupPath }) {
  let movedExistingTarget = false

  await fsp.rm(backupPath, { recursive: true, force: true })

  try {
    await fsp.rename(targetPath, backupPath)
    movedExistingTarget = true
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      throw error
    }
  }

  try {
    await fsp.rename(stagePath, targetPath)
  } catch (error) {
    if (movedExistingTarget) {
      try {
        await fsp.rm(targetPath, { recursive: true, force: true })
        await fsp.rename(backupPath, targetPath)
      } catch (restoreError) {
        error.restoreError = summarizeBundledSkillSyncError(restoreError)
      }
    }
    throw error
  }

  return { movedExistingTarget }
}

async function installBundledSkillTarget({
  skillName,
  sourcePath,
  sourceHash,
  targetPath,
  logDiagnostic,
  diagnosticBase,
  step,
}) {
  const targetParentPath = path.dirname(targetPath)
  const uniqueSuffix = `${process.pid}-${Date.now()}-${randomUUID()}`
  const stagePath = path.join(
    targetParentPath,
    `.${path.basename(targetPath)}.stage-${uniqueSuffix}`,
  )
  const backupPath = path.join(
    targetParentPath,
    `.${path.basename(targetPath)}.backup-${uniqueSuffix}`,
  )

  await applyBundledSkillSyncTestDelay(logDiagnostic, diagnosticBase, step)
  await fsp.mkdir(targetParentPath, { recursive: true })
  await fsp.rm(stagePath, { recursive: true, force: true })
  let movedExistingTarget = false

  try {
    await fsp.cp(sourcePath, stagePath, { recursive: true })
    await writeBundledSkillMarker(stagePath, { skillName, sourceHash, sourcePath })

    const replaceResult = await replaceBundledSkillTargetDirectory({
      targetPath,
      stagePath,
      backupPath,
    })
    movedExistingTarget = replaceResult.movedExistingTarget

    if (movedExistingTarget) {
      try {
        await fsp.rm(backupPath, { recursive: true, force: true })
      } catch (error) {
        logBundledSkillSyncDiagnostic(logDiagnostic, 'target-backup-cleanup-failed', {
          ...diagnosticBase,
          ...step,
          backupPath,
          error: summarizeBundledSkillSyncError(error),
        })
      }
    }
  } finally {
    try {
      await fsp.rm(stagePath, { recursive: true, force: true })
    } catch (error) {
      logBundledSkillSyncDiagnostic(logDiagnostic, 'target-stage-cleanup-failed', {
        ...diagnosticBase,
        ...step,
        stagePath,
        error: summarizeBundledSkillSyncError(error),
      })
    }
  }
}

async function ensureBundledCodexSkillTarget({
  skillName,
  sourcePath,
  sourceHash,
  targetPath,
  logDiagnostic,
  diagnosticBase,
}) {
  const step = { skillName, sourcePath, sourceHash, targetPath }

  logBundledSkillSyncDiagnostic(logDiagnostic, 'target-check-started', {
    ...diagnosticBase,
    ...step,
  })

  try {
    const status = await getBundledSkillTargetStatus({
      targetPath,
      skillName,
      sourceHash,
    })

    if (status.current) {
      logBundledSkillSyncDiagnostic(logDiagnostic, 'target-current', {
        ...diagnosticBase,
        ...step,
        targetHash: status.targetHash,
      })
      return
    }

    logBundledSkillSyncDiagnostic(logDiagnostic, 'target-stale', {
      ...diagnosticBase,
      ...step,
      reason: status.reason,
      targetHash: status.targetHash || null,
    })

    logBundledSkillSyncDiagnostic(logDiagnostic, 'target-install-started', {
      ...diagnosticBase,
      ...step,
      reason: status.reason,
      targetHash: status.targetHash || null,
    })

    await installBundledSkillTarget({
      skillName,
      sourcePath,
      sourceHash,
      targetPath,
      logDiagnostic,
      diagnosticBase,
      step,
    })

    logBundledSkillSyncDiagnostic(logDiagnostic, 'target-install-finished', {
      ...diagnosticBase,
      ...step,
    })
  } catch (error) {
    logBundledSkillSyncDiagnostic(logDiagnostic, 'target-failed', {
      ...diagnosticBase,
      ...step,
      error: summarizeBundledSkillSyncError(error),
    })
    throw error
  }
}

async function installBundledCodexSkills({
  codexHomePath,
  sourceRoot,
  skillNames,
  logDiagnostic,
  diagnosticBase,
}) {
  for (const skillName of skillNames) {
    const sourcePath = path.join(sourceRoot, skillName)
    const sourceHash = await hashDirectoryContents(sourcePath)
    const targetPaths = [
      getLegacyBundledCodexSkillPath(codexHomePath, skillName),
      getBundledCodexSkillTargetPath(codexHomePath, skillName),
    ]

    for (const targetPath of targetPaths) {
      await ensureBundledCodexSkillTarget({
        skillName,
        sourcePath,
        sourceHash,
        targetPath,
        logDiagnostic,
        diagnosticBase,
      })
    }
  }
}

export async function ensureBundledCodexSkills(options) {
  const ensureKey = buildBundledCodexSkillsEnsureKey(options)
  const inFlightKey = buildBundledCodexSkillsInFlightKey(options)
  const operationId = randomUUID()
  const caller = normalizeBundledSkillSyncCaller(options.caller)
  const logDiagnostic = options.logDiagnostic
  const diagnosticBase = buildBundledSkillSyncDiagnosticBase({
    options,
    ensureKey,
    operationId,
    caller,
  })
  const existingSync = bundledCodexSkillSyncInFlightByKey.get(inFlightKey)
  if (existingSync) {
    logBundledSkillSyncDiagnostic(logDiagnostic, 'in-flight-reused', {
      ...diagnosticBase,
      ownerCaller: existingSync.caller,
      ownerOperationId: existingSync.operationId,
      inFlightKey,
    })
    return await existingSync.promise
  }

  const activeBeforeStart = getActiveBundledCodexSkillSyncOperationIds(ensureKey)
  addActiveBundledCodexSkillSync(ensureKey, operationId)
  const startedAt = Date.now()
  const syncRecord = {
    caller,
    operationId,
    promise: null,
  }

  logBundledSkillSyncDiagnostic(logDiagnostic, 'started', {
    ...diagnosticBase,
    activeBeforeStart,
  })

  const syncPromise = (async () => {
    await installBundledCodexSkills({
      ...options,
      logDiagnostic,
      diagnosticBase,
    })
    logBundledSkillSyncDiagnostic(logDiagnostic, 'finished', {
      ...diagnosticBase,
      durationMs: Date.now() - startedAt,
    })
  })()
  syncRecord.promise = syncPromise
  bundledCodexSkillSyncInFlightByKey.set(inFlightKey, syncRecord)

  try {
    return await syncPromise
  } catch (error) {
    logBundledSkillSyncDiagnostic(logDiagnostic, 'failed', {
      ...diagnosticBase,
      durationMs: Date.now() - startedAt,
      error: summarizeBundledSkillSyncError(error),
    })
    throw error
  } finally {
    if (bundledCodexSkillSyncInFlightByKey.get(inFlightKey) === syncRecord) {
      bundledCodexSkillSyncInFlightByKey.delete(inFlightKey)
    }
    removeActiveBundledCodexSkillSync(ensureKey, operationId)
  }
}
