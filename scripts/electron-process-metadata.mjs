import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

function parseProcessRows(output) {
  return output.split(/\r?\n/).flatMap((line) => {
    const match = line.match(/^\s*(\d+)\s+(\d+)\s+(.*)$/)
    return match
      ? [
          {
            pid: Number(match[1]),
            parentPid: Number(match[2]),
            command: match[3],
          },
        ]
      : []
  })
}

async function readProcessRows() {
  const { stdout } = await execFileAsync('/bin/ps', [
    '-axo',
    'pid=,ppid=,command=',
  ])
  return parseProcessRows(stdout)
}

function getDescendants(rows, mainPid) {
  const descendantPids = new Set([mainPid])
  let changed = true
  while (changed) {
    changed = false
    for (const row of rows) {
      if (descendantPids.has(row.parentPid) && !descendantPids.has(row.pid)) {
        descendantPids.add(row.pid)
        changed = true
      }
    }
  }

  return rows.filter(
    (row) => row.pid !== mainPid && descendantPids.has(row.pid),
  )
}

function buildElectronProcessMetadata(rows, mainPid, packagedAppPath = null) {
  const descendants = getDescendants(rows, mainPid)
  const gpuProcesses = descendants.filter((row) =>
    row.command.includes('--type=gpu-process'),
  )
  const rendererProcesses = descendants.filter((row) =>
    row.command.includes('--type=renderer'),
  )
  const windowServerProcesses = rows.filter((row) =>
    /\/WindowServer(?:\s|$)/.test(row.command),
  )

  assert.equal(
    gpuProcesses.length,
    1,
    `Expected one GPU helper under Electron main process ${mainPid}, found ${gpuProcesses.length}.`,
  )
  assert.ok(
    rendererProcesses.length >= 1,
    `Expected at least one renderer under Electron main process ${mainPid}.`,
  )
  assert.equal(
    windowServerProcesses.length,
    1,
    `Expected one WindowServer process, found ${windowServerProcesses.length}.`,
  )

  return {
    mainPid,
    gpuPid: gpuProcesses[0].pid,
    rendererPid: rendererProcesses[0].pid,
    rendererPids: rendererProcesses.map((row) => row.pid),
    windowServerPid: windowServerProcesses[0].pid,
    packagedAppPath,
    capturedAt: new Date().toISOString(),
  }
}

export async function readElectronProcessMetadata(mainPid) {
  assert.ok(Number.isInteger(mainPid) && mainPid > 0, 'mainPid is required.')
  const rows = await readProcessRows()
  assert.ok(
    rows.some((row) => row.pid === mainPid),
    `Electron main process ${mainPid} is not running.`,
  )
  return buildElectronProcessMetadata(rows, mainPid)
}

export async function readPackagedElectronProcessMetadata(appPath) {
  assert.equal(
    process.platform,
    'darwin',
    'Packaged Electron process discovery requires macOS.',
  )
  const resolvedAppPath = await fsp.realpath(path.resolve(appPath))
  assert.equal(
    path.extname(resolvedAppPath),
    '.app',
    `Packaged Electron process discovery requires a .app path: ${resolvedAppPath}`,
  )
  const infoPlistPath = path.join(resolvedAppPath, 'Contents', 'Info.plist')
  const { stdout: executableNameOutput } = await execFileAsync('/usr/bin/plutil', [
    '-extract',
    'CFBundleExecutable',
    'raw',
    '-o',
    '-',
    infoPlistPath,
  ])
  const executableName = executableNameOutput.trim()
  assert.ok(executableName, `CFBundleExecutable is missing from ${infoPlistPath}.`)
  const executablePath = path.join(
    resolvedAppPath,
    'Contents',
    'MacOS',
    executableName,
  )
  const rows = await readProcessRows()
  const mainProcesses = rows.filter((row) => row.command === executablePath)
  assert.equal(
    mainProcesses.length,
    1,
    `Expected one running main process for ${resolvedAppPath}, found ${mainProcesses.length}.`,
  )
  return buildElectronProcessMetadata(
    rows,
    mainProcesses[0].pid,
    resolvedAppPath,
  )
}

export async function waitForElectronProcessMetadata(
  mainPid,
  { timeoutMs = 10_000, pollIntervalMs = 100 } = {},
) {
  const startedAt = Date.now()
  let lastError = null
  while (Date.now() - startedAt < timeoutMs) {
    try {
      return await readElectronProcessMetadata(mainPid)
    } catch (error) {
      lastError = error
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs))
    }
  }

  throw new Error(
    `Electron process roles were not ready for main process ${mainPid}: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`,
  )
}
