import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

import { createCanvas } from '@napi-rs/canvas'

const SERIES = [
  { key: 'gpu_cpu', label: 'GPU helper', color: '#4f8cff', width: 4 },
  { key: 'renderer_cpu', label: 'Renderer', color: '#43c59e', width: 3 },
  { key: 'main_cpu', label: 'Main', color: '#f4a261', width: 3 },
]
const PHASES = [
  {
    key: 'control',
    label: 'Repeated open and close',
    startEvent: 'control.started',
    endEvent: 'control.completed',
    color: '#1f5f78',
  },
  {
    key: 'waiting_before_first_output',
    label: 'Running before first output',
    startEvent: 'task.turn_started',
    endEvent: 'task.first_assistant_delta',
    color: '#493a72',
  },
  {
    key: 'streaming_card_closed',
    label: 'Streaming with card closed',
    startEvent: 'task.first_assistant_delta',
    endEvent: 'task.completed',
    color: '#613b55',
  },
]
const MINIMUM_EXECUTION_TO_CONTROL_RATIO = 1.1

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

function requirePathOption(name) {
  const value = readOption(name)
  if (!value) {
    throw new Error(`${name} is required.`)
  }
  return path.resolve(value)
}

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/)
  const headers = lines[0].split(',')
  return lines.slice(1).map((line) => {
    const values = line.split(',')
    return Object.fromEntries(headers.map((header, index) => [header, values[index]]))
  })
}

function csvRow(values) {
  return values
    .map((value) => {
      const text = String(value)
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
    })
    .join(',')
}

function average(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function percentile(values, fraction) {
  const sorted = [...values].sort((left, right) => left - right)
  const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)
  return sorted[Math.max(0, index)]
}

function summarizePhase(readings, startMs, endMs) {
  const included = readings.filter(
    (reading) => reading.timestampMs >= startMs && reading.timestampMs < endMs,
  )
  assert.ok(included.length > 0, 'A profile phase has no CPU readings.')
  const summary = { samples: included.length }
  for (const key of ['main_cpu', 'gpu_cpu', 'renderer_cpu', 'windowserver_cpu']) {
    const values = included.map((reading) => reading[key])
    summary[`${key}_average`] = average(values)
    summary[`${key}_p95`] = percentile(values, 0.95)
    summary[`${key}_maximum`] = Math.max(...values)
  }
  return summary
}

function fixed(value) {
  return Number(value).toFixed(2)
}

function findBaselineRow(rows, phase) {
  const names = {
    control: ['control', 'repeated_open_close_control'],
    waiting_before_first_output: [
      'waiting_before_first_output',
      'task_before_first_output',
    ],
    streaming_card_closed: [
      'streaming_card_closed',
      'task_streaming_card_minimized',
    ],
  }
  return rows.find((row) => names[phase].includes(row.phase)) ?? null
}

function buildComparison(phaseSummaries, baselineRows) {
  const phases = Object.fromEntries(
    Object.entries(phaseSummaries).map(([phase, current]) => {
      const baseline = findBaselineRow(baselineRows, phase)
      assert.ok(baseline, `Baseline summary is missing ${phase}.`)
      const baselineGpuAverage = Number(
        baseline.gpu_avg_cpu ?? baseline.gpu_cpu_average,
      )
      const currentGpuAverage = current.gpu_cpu_average
      return [
        phase,
        {
          baselineGpuAverage,
          currentGpuAverage,
          difference: currentGpuAverage - baselineGpuAverage,
          currentToBaselineRatio: currentGpuAverage / baselineGpuAverage,
        },
      ]
    }),
  )
  const baselineControl = phases.control.baselineGpuAverage
  const currentControl = phases.control.currentGpuAverage
  assert.ok(
    baselineControl > 0 && currentControl > 0,
    'GPU control averages must be greater than zero.',
  )
  const waitingSamples = phaseSummaries.waiting_before_first_output.samples
  const streamingSamples = phaseSummaries.streaming_card_closed.samples
  const currentExecutionGpuAverage =
    (phases.waiting_before_first_output.currentGpuAverage * waitingSamples +
      phases.streaming_card_closed.currentGpuAverage * streamingSamples) /
    (waitingSamples + streamingSamples)
  const baselineWaitingSamples = Number(
    findBaselineRow(baselineRows, 'waiting_before_first_output').samples,
  )
  const baselineStreamingSamples = Number(
    findBaselineRow(baselineRows, 'streaming_card_closed').samples,
  )
  assert.ok(
    baselineWaitingSamples > 0 && baselineStreamingSamples > 0,
    'Baseline running phases require positive sample counts.',
  )
  const baselineExecutionGpuAverage =
    (phases.waiting_before_first_output.baselineGpuAverage *
      baselineWaitingSamples +
      phases.streaming_card_closed.baselineGpuAverage *
        baselineStreamingSamples) /
    (baselineWaitingSamples + baselineStreamingSamples)
  const currentExecutionToControlRatio =
    currentExecutionGpuAverage / currentControl
  const baselineExecutionToControlRatio =
    baselineExecutionGpuAverage / baselineControl
  return {
    phases,
    shapeCriterion: {
      minimumExecutionToControlRatio: MINIMUM_EXECUTION_TO_CONTROL_RATIO,
      baselineExecutionGpuAverage,
      baselineExecutionToControlRatio,
      baselineMatches:
        baselineExecutionToControlRatio >= MINIMUM_EXECUTION_TO_CONTROL_RATIO,
      currentExecutionGpuAverage,
      currentExecutionToControlRatio,
      currentMatches:
        currentExecutionToControlRatio >= MINIMUM_EXECUTION_TO_CONTROL_RATIO,
    },
    baselineRunningAboveControl:
      phases.waiting_before_first_output.baselineGpuAverage > baselineControl &&
      phases.streaming_card_closed.baselineGpuAverage > baselineControl,
    currentRunningAboveControl:
      phases.waiting_before_first_output.currentGpuAverage > currentControl &&
      phases.streaming_card_closed.currentGpuAverage > currentControl,
  }
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const readingsPath = requirePathOption('--readings')
const markersPath = requirePathOption('--markers')
const outputDirectory = requirePathOption('--output')
const baselineSummaryOption = readOption('--baseline-summary')
const baselineSummaryPath = baselineSummaryOption
  ? path.resolve(baselineSummaryOption)
  : null

const readingRows = parseCsv(await fsp.readFile(readingsPath, 'utf8'))
const readings = readingRows.map((row) => ({
  ...row,
  timestampMs: Date.parse(row.timestamp),
  main_cpu: Number(row.main_cpu),
  gpu_cpu: Number(row.gpu_cpu),
  renderer_cpu: Number(row.renderer_cpu),
  windowserver_cpu: Number(row.windowserver_cpu),
}))
assert.ok(readings.length >= 3, 'At least three CPU readings are required.')
assert.ok(
  readings.every((reading) =>
    [
      reading.timestampMs,
      reading.main_cpu,
      reading.gpu_cpu,
      reading.renderer_cpu,
      reading.windowserver_cpu,
    ].every(Number.isFinite),
  ),
  'Every CPU reading requires a valid timestamp and numeric process values.',
)

const markers = (await fsp.readFile(markersPath, 'utf8'))
  .split(/\r?\n/)
  .filter((line) => line.trim())
  .map((line) => JSON.parse(line))
const markerByEvent = new Map(markers.map((marker) => [marker.event, marker]))
for (const phase of PHASES) {
  assert.ok(markerByEvent.has(phase.startEvent), `${phase.startEvent} is missing.`)
  assert.ok(markerByEvent.has(phase.endEvent), `${phase.endEvent} is missing.`)
}

const phaseSummaries = Object.fromEntries(
  PHASES.map((phase) => {
    const startMs = Date.parse(markerByEvent.get(phase.startEvent).timestamp)
    const endMs = Date.parse(markerByEvent.get(phase.endEvent).timestamp)
    return [
      phase.key,
      {
        startTimestamp: new Date(startMs).toISOString(),
        endTimestamp: new Date(endMs).toISOString(),
        durationSeconds: (endMs - startMs) / 1000,
        ...summarizePhase(readings, startMs, endMs),
      },
    ]
  }),
)

await fsp.mkdir(outputDirectory, { recursive: true })
const summaryHeader = [
  'phase',
  'start_timestamp',
  'end_timestamp',
  'duration_seconds',
  'samples',
  ...['main', 'gpu', 'renderer', 'windowserver'].flatMap((role) => [
    `${role}_avg_cpu`,
    `${role}_p95_cpu`,
    `${role}_max_cpu`,
  ]),
]
const summaryRows = Object.entries(phaseSummaries).map(([phase, summary]) =>
  csvRow([
    phase,
    summary.startTimestamp,
    summary.endTimestamp,
    fixed(summary.durationSeconds),
    summary.samples,
    ...['main', 'gpu', 'renderer', 'windowserver'].flatMap((role) => [
      fixed(summary[`${role}_cpu_average`]),
      fixed(summary[`${role}_cpu_p95`]),
      fixed(summary[`${role}_cpu_maximum`]),
    ]),
  ]),
)
const phaseSummaryPath = path.join(outputDirectory, 'phase-summary.csv')
await fsp.writeFile(
  phaseSummaryPath,
  `${csvRow(summaryHeader)}\n${summaryRows.join('\n')}\n`,
)

let comparison = null
if (baselineSummaryPath) {
  const baselineRows = parseCsv(await fsp.readFile(baselineSummaryPath, 'utf8'))
  comparison = buildComparison(phaseSummaries, baselineRows)
  await fsp.writeFile(
    path.join(outputDirectory, 'baseline-comparison.json'),
    `${JSON.stringify(comparison, null, 2)}\n`,
  )
}

const width = 1400
const height = 760
const plot = { left: 95, right: 1350, top: 105, bottom: 600 }
const firstTimestampMs = readings[0].timestampMs
const lastTimestampMs = readings.at(-1).timestampMs
const durationMs = Math.max(1, lastTimestampMs - firstTimestampMs)
const maximumCpu = Math.max(
  100,
  ...readings.flatMap((reading) => SERIES.map((series) => reading[series.key])),
)
const yMaximum = Math.ceil(maximumCpu / 10) * 10
const x = (timestampMs) =>
  plot.left + ((timestampMs - firstTimestampMs) / durationMs) * (plot.right - plot.left)
const y = (cpu) =>
  plot.bottom - (cpu / yMaximum) * (plot.bottom - plot.top)

const canvas = createCanvas(width, height)
const context = canvas.getContext('2d')
context.fillStyle = '#11151b'
context.fillRect(0, 0, width, height)
context.fillStyle = '#f2f5f8'
context.font = 'bold 28px sans-serif'
context.fillText('Talk running-card CPU profile', plot.left, 48)
context.fillStyle = '#9eabb8'
context.font = '16px sans-serif'
context.fillText(
  'One-second macOS top readings aligned to task phase markers',
  plot.left,
  75,
)

for (const phase of PHASES) {
  const startMs = Date.parse(markerByEvent.get(phase.startEvent).timestamp)
  const endMs = Date.parse(markerByEvent.get(phase.endEvent).timestamp)
  context.fillStyle = `${phase.color}66`
  context.fillRect(
    x(startMs),
    plot.top,
    Math.max(1, x(endMs) - x(startMs)),
    plot.bottom - plot.top,
  )
  context.fillStyle = '#c7d0da'
  context.font = '14px sans-serif'
  context.textAlign = 'center'
  context.fillText(phase.label, (x(startMs) + x(endMs)) / 2, plot.bottom + 48)
}

context.strokeStyle = '#33404d'
context.lineWidth = 1
context.textAlign = 'right'
context.font = '14px sans-serif'
for (let cpu = 0; cpu <= yMaximum; cpu += 20) {
  context.beginPath()
  context.moveTo(plot.left, y(cpu))
  context.lineTo(plot.right, y(cpu))
  context.stroke()
  context.fillStyle = '#9eabb8'
  context.fillText(`${cpu}%`, plot.left - 12, y(cpu) + 5)
}

for (const series of SERIES) {
  context.strokeStyle = series.color
  context.lineWidth = series.width
  context.beginPath()
  readings.forEach((reading, index) => {
    if (index === 0) {
      context.moveTo(x(reading.timestampMs), y(reading[series.key]))
    } else {
      context.lineTo(x(reading.timestampMs), y(reading[series.key]))
    }
  })
  context.stroke()
}

const markerLabels = [
  ['task.turn_started', 'Task start', 0],
  ['task.first_assistant_delta', 'First output', 20],
  ['task.completed', 'Complete', 0],
]
for (const [event, label, labelOffset] of markerLabels) {
  const timestampMs = Date.parse(markerByEvent.get(event).timestamp)
  context.strokeStyle = '#d5dce3'
  context.lineWidth = 1
  context.setLineDash([7, 6])
  context.beginPath()
  context.moveTo(x(timestampMs), plot.top)
  context.lineTo(x(timestampMs), plot.bottom)
  context.stroke()
  context.setLineDash([])
  context.save()
  context.translate(x(timestampMs) + 6, plot.top + 15 + labelOffset)
  context.rotate(Math.PI / 2)
  context.fillStyle = '#f2f5f8'
  context.font = '14px sans-serif'
  context.textAlign = 'left'
  context.fillText(label, 0, 0)
  context.restore()
}

context.textAlign = 'left'
let legendX = plot.left
for (const series of SERIES) {
  context.strokeStyle = series.color
  context.lineWidth = series.width
  context.beginPath()
  context.moveTo(legendX, 700)
  context.lineTo(legendX + 34, 700)
  context.stroke()
  context.fillStyle = '#d5dce3'
  context.font = '15px sans-serif'
  context.fillText(series.label, legendX + 44, 705)
  legendX += 190
}

const pngPath = path.join(outputDirectory, 'cpu-profile.png')
await fsp.writeFile(pngPath, canvas.toBuffer('image/png'))

const svgPolylines = SERIES.map((series) => {
  const points = readings
    .map((reading) => `${x(reading.timestampMs).toFixed(2)},${y(reading[series.key]).toFixed(2)}`)
    .join(' ')
  return `<polyline points="${points}" fill="none" stroke="${series.color}" stroke-width="${series.width}" stroke-linejoin="round" />`
}).join('\n')
const svgPhaseRects = PHASES.map((phase) => {
  const startMs = Date.parse(markerByEvent.get(phase.startEvent).timestamp)
  const endMs = Date.parse(markerByEvent.get(phase.endEvent).timestamp)
  return `<rect x="${x(startMs).toFixed(2)}" y="${plot.top}" width="${Math.max(1, x(endMs) - x(startMs)).toFixed(2)}" height="${plot.bottom - plot.top}" fill="${phase.color}" opacity="0.4" />`
}).join('\n')
const svgPath = path.join(outputDirectory, 'cpu-profile.svg')
await fsp.writeFile(
  svgPath,
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="#11151b" />
  <text x="${plot.left}" y="48" fill="#f2f5f8" font-family="sans-serif" font-size="28" font-weight="700">Talk running-card CPU profile</text>
  <text x="${plot.left}" y="75" fill="#9eabb8" font-family="sans-serif" font-size="16">One-second macOS top readings aligned to Playwright harness markers</text>
  ${svgPhaseRects}
  ${svgPolylines}
  <text x="${plot.left}" y="700" fill="#d5dce3" font-family="sans-serif" font-size="15">${escapeXml(SERIES.map((series) => series.label).join(' | '))}</text>
</svg>\n`,
)

const analysis = {
  readingsPath,
  markersPath,
  phaseSummaryPath,
  pngPath,
  svgPath,
  sampleCount: readings.length,
  phaseSummaries,
  comparison,
}
await fsp.writeFile(
  path.join(outputDirectory, 'analysis.json'),
  `${JSON.stringify(analysis, null, 2)}\n`,
)
console.log(JSON.stringify(analysis))
