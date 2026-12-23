import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import test from 'node:test'
import vm from 'node:vm'
import { buildUserTimeContext } from '../../electron/prompts/user-time-context.mjs'
import { buildCustomWidgetBuilderDeveloperInstructions } from '../../electron/prompts/custom-feed-widget-prompts.mjs'

test('local dates cross UTC midnight and use the device timezone by default', () => {
  const moduleUrl = new URL('../../electron/prompts/user-time-context.mjs', import.meta.url).href
  const script = `import { buildUserTimeContext } from ${JSON.stringify(moduleUrl)};
    console.log(buildUserTimeContext({ now: new Date('2026-09-08T01:30:00Z') }))`
  for (const [timeZone, local] of [
    ['America/Los_Angeles', '2026-09-07 18:30:00'],
    ['Asia/Tokyo', '2026-09-08 10:30:00'],
  ]) {
    const context = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      env: { ...process.env, TZ: timeZone }, encoding: 'utf8',
    })
    assert.ok(context.includes(timeZone))
    assert.ok(context.includes(local))
    assert.ok(context.includes('2026-09-08T01:30:00.000Z'))
  }
})

test('local time follows daylight saving transitions', () => {
  for (const [instant, local] of [
    ['2026-03-08T09:30:00Z', '2026-03-08 01:30:00'],
    ['2026-03-08T10:30:00Z', '2026-03-08 03:30:00'],
    ['2026-11-01T08:30:00Z', '2026-11-01 01:30:00'],
    ['2026-11-01T09:30:00Z', '2026-11-01 01:30:00'],
  ]) {
    assert.ok(buildUserTimeContext({ now: new Date(instant), timeZone: 'America/Los_Angeles' }).includes(local))
  }
})

test('outbound app-server, exec, and widget instructions carry fresh local context', () => {
  const source = readFileSync(new URL('../../electron/main.mjs', import.meta.url), 'utf8')
  const functions = [
    'buildCodexDeveloperInstructions', 'buildCodexTomlString',
    'buildCodexDeveloperInstructionArgs', 'buildAppServerThreadStartParams',
    'buildAppServerThreadResumeParams',
  ].map((name) => {
    const start = source.indexOf(`function ${name}(`)
    const end = source.indexOf('\n}\n', start)
    assert.ok(start >= 0 && end > start)
    return source.slice(start, end + 2)
  }).join('\n')
  let timeZone = 'America/Los_Angeles'
  let now = new Date('2026-09-08T01:30:00Z')
  const context = vm.createContext({
    getMarbleSystemPrompt: () => 'Cached baseline instructions',
    buildUserTimeContext: () => buildUserTimeContext({ now, timeZone }),
    CODEX_APP_SERVER_APPROVAL_PARAMS: {},
    buildAppServerThreadRuntimeParams: () => ({}),
    buildAppServerThreadModelOverrides: () => ({}),
  })
  vm.runInContext(functions, context)
  const started = context.buildAppServerThreadStartParams('/workspace', 'read-only', {})
  assert.ok(started.developerInstructions.includes('2026-09-07 18:30:00'))
  const widget = buildCustomWidgetBuilderDeveloperInstructions(context.buildCodexDeveloperInstructions())
  assert.equal(context.buildAppServerThreadStartParams('/workspace', 'read-only', {}, {
    developerInstructions: widget,
  }).developerInstructions, widget)
  assert.ok(widget.includes('America/Los_Angeles'))

  timeZone = 'Asia/Kolkata'
  now = new Date('2026-09-09T01:30:00Z')
  const resumed = context.buildAppServerThreadResumeParams('thread-1', {})
  assert.ok(resumed.developerInstructions.includes('2026-09-09 07:00:00'))
  assert.ok(resumed.developerInstructions.includes(timeZone))
  assert.ok(!resumed.developerInstructions.includes('America/Los_Angeles'))
  const [, config] = context.buildCodexDeveloperInstructionArgs()
  assert.equal(JSON.parse(config.slice('developer_instructions='.length)), resumed.developerInstructions)
})
