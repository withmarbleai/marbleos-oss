import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import path from 'node:path'

import {
  getBundledCodexSkillMarkerPath,
  getBundledCodexSkillTargetPath,
  getLegacyBundledCodexSkillPath,
} from '../../electron/codex-bundled-skills.mjs'
import {
  UI_TIMEOUT_MS,
  closeIsolatedElectronApp,
  launchIsolatedElectronApp,
  mainLogMessageIs,
  readJsonl,
  secondMainLogArg,
  sleep,
  waitForMarbleApi,
} from './e2e-app-harness.mjs'

const DIAGNOSTIC_LOG_MESSAGE = '[codex] bundled skill sync diagnostic.'
const RUNTIME_READINESS_LOG_MESSAGE = '[codex] runtime readiness diagnostic.'
const BUNDLED_SKILL_NAME = 'visual-brand-qa'

function getBundledSkillSyncDiagnostics(entries) {
  return entries
    .filter((entry) => mainLogMessageIs(entry, DIAGNOSTIC_LOG_MESSAGE))
    .map((entry) => secondMainLogArg(entry))
}

function getRuntimeReadinessDiagnostics(entries) {
  return entries
    .filter((entry) => mainLogMessageIs(entry, RUNTIME_READINESS_LOG_MESSAGE))
    .map((entry) => secondMainLogArg(entry))
}

async function removeInstalledBundledSkillMarkers(userDataDir) {
  const codexHomePath = path.join(userDataDir, 'codex-home')
  const targetPaths = [
    getLegacyBundledCodexSkillPath(codexHomePath, BUNDLED_SKILL_NAME),
    getBundledCodexSkillTargetPath(codexHomePath, BUNDLED_SKILL_NAME),
  ]

  await Promise.all(
    targetPaths.map((targetPath) =>
      fsp.rm(getBundledCodexSkillMarkerPath(targetPath), { force: true }),
    ),
  )
}

async function waitForWorkspaceRuntimeReady(session, sinceIso) {
  const startedAt = Date.now()
  let runtimeDiagnostics = []

  while (Date.now() - startedAt < UI_TIMEOUT_MS) {
    runtimeDiagnostics = getRuntimeReadinessDiagnostics(
      await readJsonl(session.mainLogPath, sinceIso),
    )
    const commandReady = runtimeDiagnostics.find(
      (entry) =>
        entry.event === 'ready' &&
        entry.mode === 'commands' &&
        entry.caller === 'workspace:set-root',
    )
    if (commandReady) {
      return runtimeDiagnostics
    }

    await sleep(250)
  }

  throw new Error(
    `Timed out waiting for initial workspace runtime readiness. Saw ${runtimeDiagnostics.length} runtime diagnostic entries.`,
  )
}

async function waitForWorkspacePickerRuntimeEvidence(session, sinceIso) {
  const startedAt = Date.now()
  let bundledDiagnostics = []
  let runtimeDiagnostics = []

  while (Date.now() - startedAt < UI_TIMEOUT_MS) {
    const entries = await readJsonl(session.mainLogPath, sinceIso)
    bundledDiagnostics = getBundledSkillSyncDiagnostics(entries)
    runtimeDiagnostics = getRuntimeReadinessDiagnostics(entries)

    const failures = bundledDiagnostics.filter(
      (entry) => entry.event === 'failed' || entry.event === 'target-failed',
    )

    const runtimeModesByCaller = new Map()
    for (const entry of runtimeDiagnostics) {
      if (!entry.caller || !entry.mode) {
        continue
      }
      const modes = runtimeModesByCaller.get(entry.caller) || new Set()
      modes.add(entry.mode)
      runtimeModesByCaller.set(entry.caller, modes)
    }

    const bundledCallers = new Set(
      bundledDiagnostics.map((entry) => entry.caller).filter(Boolean),
    )
    const commandRuntimeReady = runtimeDiagnostics.some(
      (entry) =>
        entry.event === 'ready' &&
        entry.mode === 'commands' &&
        entry.caller === 'workspace:set-root',
    )
    const bundledInstallFinished = bundledDiagnostics.some(
      (entry) =>
        entry.event === 'finished' &&
        entry.caller === 'workspace:set-root',
    )
    const mcpReadinessObserved =
      runtimeModesByCaller.get('codex:list-mcp-servers')?.has('auth')
    const mcpSkippedBundledSkills = !bundledCallers.has('codex:list-mcp-servers')

    if (
      commandRuntimeReady &&
      bundledInstallFinished &&
      mcpReadinessObserved &&
      mcpSkippedBundledSkills
    ) {
      return {
        bundledDiagnostics,
        runtimeDiagnostics,
        failures,
      }
    }

    await sleep(250)
  }

  throw new Error(
    `Timed out waiting for workspace picker runtime evidence. Saw ${runtimeDiagnostics.length} runtime and ${bundledDiagnostics.length} bundled diagnostic entries.`,
  )
}

let session = null

try {
  if (process.platform !== 'darwin') {
    console.log(
      JSON.stringify({
        status: 'skipped',
        test: 'codex-bundled-skill-sync-diagnostics',
        reason: 'macOS e2e requested for this investigation',
        platform: process.platform,
      }),
    )
    process.exit(0)
  }

  session = await launchIsolatedElectronApp({
    tempPrefix: 'marble-codex-skill-sync-e2e-',
    electronEnv: {
      MARBLEOS_E2E_BUNDLED_SKILL_SYNC_DELAY_MS: '150',
    },
  })
  await waitForMarbleApi(session.page)

  const setupStartedAt = new Date().toISOString()
  const firstWorkspace = await session.page.evaluate(async () => {
    await window.marble.setExperienceMode('classic')
    const firstWorkspace = await window.marble.createFreshWorkspace(
      'Bundled Skill Picker E2E A',
    )
    await window.marble.selectWorkspace(firstWorkspace.root)
    await window.marble.getBootstrap()
    return firstWorkspace
  })
  const secondWorkspaceName = `Bundled Skill Picker E2E B ${Date.now()}`
  const secondWorkspace = {
    root: path.join(session.userDataDir, 'Workspaces', secondWorkspaceName),
  }
  await fsp.mkdir(secondWorkspace.root, { recursive: true })
  const workspaces = { firstWorkspace, secondWorkspace }

  assert.ok(workspaces.firstWorkspace.root)
  assert.ok(workspaces.secondWorkspace.root)

  await session.page.getByRole('button', {
    name: new RegExp(`Change workspace: ${workspaces.firstWorkspace.root.split('/').pop()}`),
  }).waitFor({ timeout: UI_TIMEOUT_MS })
  await waitForWorkspaceRuntimeReady(session, setupStartedAt)
  await removeInstalledBundledSkillMarkers(session.userDataDir)

  const workspaceClickStartedAt = new Date().toISOString()
  await session.page.getByRole('button', { name: /Change workspace/i }).click()
  await session.page.getByRole('button', {
    name: workspaces.secondWorkspace.root.split('/').pop(),
    exact: true,
  }).click()

  const {
    bundledDiagnostics,
    runtimeDiagnostics,
    failures,
  } = await waitForWorkspacePickerRuntimeEvidence(session, workspaceClickStartedAt)
  assert.equal(failures.length, 0)

  const runtimeCallers = Array.from(
    new Set(runtimeDiagnostics.map((entry) => entry.caller).filter(Boolean)),
  )
  const bundledCallers = Array.from(
    new Set(bundledDiagnostics.map((entry) => entry.caller).filter(Boolean)),
  )
  assert.ok(runtimeCallers.includes('codex:list-mcp-servers'))
  assert.ok(runtimeCallers.includes('workspace:set-root'))
  assert.deepEqual(bundledCallers, ['workspace:set-root'])

  console.log(
    JSON.stringify({
      status: 'passed',
      test: 'codex-bundled-skill-sync-diagnostics',
      platform: process.platform,
      action: 'single workspace picker click',
      runtimeDiagnosticCount: runtimeDiagnostics.length,
      bundledDiagnosticCount: bundledDiagnostics.length,
      runtimeCallers,
      bundledCallers,
      failures,
    }),
  )
} finally {
  await closeIsolatedElectronApp(session)
}
