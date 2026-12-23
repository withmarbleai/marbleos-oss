import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

import { readPackagedElectronProcessMetadata } from './electron-process-metadata.mjs'

const DEFAULT_INTERVAL_MS = 1_000

function readOption(name) {
  const index = process.argv.indexOf(name)
  if (index < 0) {
    return null
  }
  const value = process.argv[index + 1]
  if (!value || value.startsWith('--')) {
    throw new Error(`${name} requires a value.`)
  }
  return value
}

function requireOption(name) {
  const value = readOption(name)
  if (!value) {
    throw new Error(`${name} is required.`)
  }
  return path.resolve(value)
}

function optionalPathOption(name) {
  const value = readOption(name)
  return value ? path.resolve(value) : null
}

function csvRow(values) {
  return values
    .map((value) => {
      const text = String(value)
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
    })
    .join(',')
}

function parseSystemCpu(topOutput) {
  const match = topOutput.match(
    /CPU usage:\s*([\d.]+)% user,\s*([\d.]+)% sys,\s*([\d.]+)% idle/,
  )
  if (!match) {
    throw new Error('top output did not contain system CPU usage.')
  }
  return {
    user: Number(match[1]),
    system: Number(match[2]),
    idle: Number(match[3]),
  }
}

function parseProcessCpu(topOutput) {
  const readings = new Map()
  for (const line of topOutput.split(/\r?\n/)) {
    const match = line.match(/^\s*(\d+)\s+([\d.]+)\s+\S+\s+\S+\s+.+$/)
    if (match) {
      readings.set(Number(match[1]), Number(match[2]))
    }
  }
  return readings
}

function splitTopSamples(topOutput) {
  const sampleStarts = []
  const samplePattern = /^Processes:/gm
  for (const match of topOutput.matchAll(samplePattern)) {
    sampleStarts.push(match.index)
  }

  return sampleStarts.map((start, index) =>
    topOutput.slice(start, sampleStarts[index + 1] ?? topOutput.length).trim(),
  )
}

function parseSampleTimestamp(topOutput) {
  const match = topOutput.match(
    /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2}):(\d{2})$/m,
  )
  if (!match) {
    throw new Error('top output did not contain a sample timestamp.')
  }

  return new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6]),
  ).toISOString()
}

function processIsAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    if (error?.code === 'ESRCH') {
      return false
    }
    throw error
  }
}

const readingsPath = requireOption('--output')
const rawOutputPath = requireOption('--raw-output')
const metadataPath = `${readingsPath}.metadata.json`
const configuredProcessMetadataPath = optionalPathOption('--processes')
const packagedAppPath = optionalPathOption('--app-path')
const stopFilePath = optionalPathOption('--stop-file')
assert.notEqual(
  Boolean(configuredProcessMetadataPath),
  Boolean(packagedAppPath),
  'Provide exactly one of --processes or --app-path.',
)
const configuredIntervalMs = Number(readOption('--interval-ms') ?? DEFAULT_INTERVAL_MS)
assert.ok(
  Number.isInteger(configuredIntervalMs) && configuredIntervalMs >= 1_000,
  '--interval-ms must be an integer greater than or equal to 1000.',
)
assert.equal(process.platform, 'darwin', 'This sampler requires macOS top.')
assert.equal(
  stopFilePath ? existsSync(stopFilePath) : false,
  false,
  `Stop file already exists: ${stopFilePath}`,
)

const processMetadata = packagedAppPath
  ? await readPackagedElectronProcessMetadata(packagedAppPath)
  : JSON.parse(await fsp.readFile(configuredProcessMetadataPath, 'utf8'))
const processMetadataPath = configuredProcessMetadataPath
  ?? path.join(path.dirname(readingsPath), 'processes.json')
if (packagedAppPath) {
  await fsp.mkdir(path.dirname(processMetadataPath), { recursive: true })
  await fsp.writeFile(
    processMetadataPath,
    `${JSON.stringify(processMetadata, null, 2)}\n`,
  )
}
for (const field of ['mainPid', 'gpuPid', 'rendererPid', 'windowServerPid']) {
  assert.ok(Number.isInteger(processMetadata[field]), `${field} is missing.`)
}

const rolePids = {
  main: processMetadata.mainPid,
  gpu: processMetadata.gpuPid,
  renderer: processMetadata.rendererPid,
  windowServer: processMetadata.windowServerPid,
}
const topArguments = [
  '-l',
  '0',
  '-s',
  String(configuredIntervalMs / 1_000),
  ...Object.values(rolePids).flatMap((pid) => ['-pid', String(pid)]),
  '-stats',
  'pid,cpu,time,threads,command',
]
const header = csvRow([
  'timestamp',
  'elapsed_seconds',
  'system_user_cpu',
  'system_cpu',
  'system_idle_cpu',
  'main_cpu',
  'gpu_cpu',
  'renderer_cpu',
  'windowserver_cpu',
])
await fsp.mkdir(path.dirname(readingsPath), { recursive: true })
await fsp.mkdir(path.dirname(rawOutputPath), { recursive: true })
await fsp.writeFile(readingsPath, `${header}\n`)
await fsp.writeFile(rawOutputPath, '')

const captureStartedAt = new Date().toISOString()
const captureStartedAtMs = Date.now()
let stopping = false
let topProcess = null
const stopCapture = () => {
  stopping = true
  topProcess?.kill('SIGINT')
}
process.once('SIGINT', stopCapture)
process.once('SIGTERM', stopCapture)

let rawTopOutput = ''
let topErrorOutput = ''
topProcess = spawn('/usr/bin/top', topArguments, {
  stdio: ['ignore', 'pipe', 'pipe'],
})
topProcess.stdout.setEncoding('utf8')
topProcess.stderr.setEncoding('utf8')
topProcess.stdout.on('data', (chunk) => {
  rawTopOutput += chunk
})
topProcess.stderr.on('data', (chunk) => {
  topErrorOutput += chunk
})

const topCompletion = new Promise((resolve, reject) => {
  topProcess.once('error', reject)
  topProcess.once('close', (code, signal) => {
    resolve({ code, signal })
  })
})

const processMonitor = setInterval(() => {
  if (
    stopping ||
    !processIsAlive(rolePids.main) ||
    (stopFilePath && existsSync(stopFilePath))
  ) {
    stopCapture()
  }
}, 250)

const topResult = await topCompletion.finally(() => {
  clearInterval(processMonitor)
})
if (topResult.code !== 0 && topResult.signal !== 'SIGINT') {
  throw new Error(
    `top exited unexpectedly with code ${topResult.code}, signal ${topResult.signal}: ${topErrorOutput}`,
  )
}

const allSamples = splitTopSamples(rawTopOutput)
assert.ok(allSamples.length >= 2, 'top did not produce a valid CPU sample.')
const validSamples = allSamples.slice(1)
await fsp.writeFile(rawOutputPath, rawTopOutput)

const sampleHasEveryProcess = (sample) => {
  const processCpu = parseProcessCpu(sample)
  return Object.values(rolePids).every((pid) => processCpu.has(pid))
}
const firstIncompleteSampleIndex = validSamples.findIndex(
  (sample) => !sampleHasEveryProcess(sample),
)
const completeSamples = firstIncompleteSampleIndex === -1
  ? validSamples
  : validSamples.slice(0, firstIncompleteSampleIndex)
const incompleteSamples = firstIncompleteSampleIndex === -1
  ? []
  : validSamples.slice(firstIncompleteSampleIndex)
assert.ok(
  incompleteSamples.every((sample) => !sampleHasEveryProcess(sample)),
  'A tracked process disappeared and then returned in later top samples.',
)
assert.ok(
  completeSamples.length >= 1,
  'top did not produce a complete CPU sample before Electron exited.',
)

const rows = completeSamples.map((sample) => {
  const capturedAt = parseSampleTimestamp(sample)
  const capturedAtMs = Date.parse(capturedAt)
  const systemCpu = parseSystemCpu(sample)
  const processCpu = parseProcessCpu(sample)
  for (const [role, pid] of Object.entries(rolePids)) {
    assert.ok(
      processCpu.has(pid),
      `top sample ${capturedAt} is missing the ${role} process ${pid}.`,
    )
  }
  const row = csvRow([
    capturedAt,
    ((capturedAtMs - captureStartedAtMs) / 1000).toFixed(3),
    systemCpu.user.toFixed(2),
    systemCpu.system.toFixed(2),
    systemCpu.idle.toFixed(2),
    processCpu.get(rolePids.main).toFixed(2),
    processCpu.get(rolePids.gpu).toFixed(2),
    processCpu.get(rolePids.renderer).toFixed(2),
    processCpu.get(rolePids.windowServer).toFixed(2),
  ])
  return row
})
await fsp.writeFile(readingsPath, `${header}\n${rows.join('\n')}\n`)

const captureCompletedAt = new Date().toISOString()
const captureMetadata = {
  captureStartedAt,
  captureCompletedAt,
  durationSeconds:
    (Date.parse(captureCompletedAt) - Date.parse(captureStartedAt)) / 1000,
  intervalMs: configuredIntervalMs,
  discardedInitialSampleCount: 1,
  discardedTrailingIncompleteSampleCount: incompleteSamples.length,
  sampleCount: completeSamples.length,
  topCommand: ['/usr/bin/top', ...topArguments],
  processMetadataPath,
  stopFilePath,
  readingsPath,
  rawOutputPath,
  rolePids,
}
await fsp.writeFile(metadataPath, `${JSON.stringify(captureMetadata, null, 2)}\n`)
console.log(JSON.stringify(captureMetadata))
