import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import vm from 'node:vm'
import { isDirectCodexUserInstructionSkill } from '../../electron/codex-user-instructions.mjs'

const mainSource = readFileSync(
  new URL('../../electron/main.mjs', import.meta.url),
  'utf8',
)

test('direct user instruction paths exclude same-named workspace skills', () => {
  const codexHomePath = path.join(os.tmpdir(), 'marbleos-codex-home')
  const protectedNames = new Set(['bundled-instruction'])
  const directPath = path.join(
    codexHomePath,
    'skills',
    'supabase-db-readonly',
    'SKILL.md',
  )

  assert.equal(
    isDirectCodexUserInstructionSkill(
      { name: 'supabase-db-readonly', path: directPath },
      codexHomePath,
      protectedNames,
    ),
    true,
  )
  assert.equal(
    isDirectCodexUserInstructionSkill(
      {
        name: 'supabase-db-readonly',
        path: path.join(
          os.tmpdir(),
          'workspace',
          '.agents',
          'skills',
          'supabase-db-readonly',
          'SKILL.md',
        ),
      },
      codexHomePath,
      protectedNames,
    ),
    false,
  )
  assert.equal(
    isDirectCodexUserInstructionSkill(
      {
        name: 'bundled-instruction',
        path: path.join(
          codexHomePath,
          'skills',
          'bundled-instruction',
          'SKILL.md',
        ),
      },
      codexHomePath,
      protectedNames,
    ),
    false,
  )
})

function createInstructionHarness(skills) {
  const cwd = path.join(os.tmpdir(), 'workspace')
  const requests = []
  const context = vm.createContext({
    settings: { currentWorkspaceRoot: cwd },
    CODEX_RUNTIME_READINESS_COMMANDS: 'commands',
    ensureCodexAppServer: async () => {},
    sendAppServerRequest: async (method, input) => {
      requests.push(method)
      assert.deepEqual(Array.from(input.cwds), [cwd])
      return { data: [{ cwd, skills }] }
    },
    getCodexHomePath: () => path.join(os.tmpdir(), 'marbleos-codex-home'),
    getProtectedCodexInstructionNames: () => new Set(['bundled-instruction']),
    isDirectCodexUserInstructionSkill,
  })
  const start = mainSource.indexOf('function getSkillsListEntry(')
  const end = mainSource.indexOf('async function reloadCodexInstructions(', start)
  vm.runInContext(mainSource.slice(start, end), context)
  return {
    requests,
    list: () => context.listCodexSkillsForCurrentWorkspace(),
    resolve: (names) => context.resolveCodexSkillInputItems(cwd, names),
  }
}

test('instruction resolver skips skills/list when no instruction is selected', async () => {
  const harness = createInstructionHarness([])
  assert.equal((await harness.resolve([])).length, 0)
  assert.deepEqual(harness.requests, [])
})

test('picker and turn resolution select only enabled direct user instructions', async () => {
  const home = path.join(os.tmpdir(), 'marbleos-codex-home')
  const direct = (name) => ({
    name, enabled: true, path: path.join(home, 'skills', name, 'SKILL.md'),
  })
  const userSkill = direct('summarize')
  const harness = createInstructionHarness([
    { ...userSkill, path: path.join(os.tmpdir(), 'workspace', '.agents', 'skills', 'summarize', 'SKILL.md') },
    userSkill,
    direct('bundled-instruction'),
    { ...direct('disabled'), enabled: false },
  ])

  assert.deepEqual(Array.from(await harness.list(), (skill) => skill.name), ['summarize'])
  const items = await harness.resolve(['summarize'])
  assert.equal(items.length, 1)
  assert.deepEqual({ ...items[0] }, { type: 'skill', name: userSkill.name, path: userSkill.path })
  assert.deepEqual(harness.requests, ['skills/list', 'skills/list'])
  await assert.rejects(harness.resolve(['disabled']), /disabled/)
  await assert.rejects(harness.resolve(['bundled-instruction']), /not available/)
})
