import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import {
  buildCodexRuntimeFeatureArgs,
  buildDisabledCodexSkillsToml,
} from '../../electron/codex-runtime-feature-args.mjs'

async function createSkill(codexHomePath, pluginName, version, skillName) {
  const skillPath = path.join(
    codexHomePath,
    'plugins',
    'cache',
    'openai-curated-remote',
    pluginName,
    version,
    'skills',
    skillName,
    'SKILL.md',
  )
  await mkdir(path.dirname(skillPath), { recursive: true })
  await writeFile(skillPath, `# ${skillName}\n`)
  return skillPath
}

test('Codex task processes disable Apps and their cached plugin skills', async (t) => {
  const codexHomePath = await mkdtemp(
    path.join(os.tmpdir(), 'marble-codex-home-'),
  )
  t.after(() => rm(codexHomePath, { recursive: true, force: true }))

  const appPluginSkills = [
    ['github', '0.1.0', 'github'],
    ['gmail', '0.1.5', 'gmail'],
    ['google-drive', '0.1.11', 'google-drive'],
    ['linear', '5.0.0', 'linear'],
    ['notion', '0.1.7', 'notion-research-documentation'],
    ['slack', '0.1.4', 'slack'],
  ]
  const appPluginSkillPaths = await Promise.all(
    appPluginSkills.map(([pluginName, version, skillName]) =>
      createSkill(codexHomePath, pluginName, version, skillName),
    ),
  )
  const unrelatedSkillPath = await createSkill(
    codexHomePath,
    'vercel',
    '0.21.4',
    'vercel-cli',
  )

  const disabledSkillsToml = [
    '{name="imagegen",enabled=false}',
    ...appPluginSkillPaths.sort()
      .map((skillPath) => `{path=${JSON.stringify(skillPath)},enabled=false}`),
  ].join(',')

  assert.deepEqual(buildCodexRuntimeFeatureArgs(codexHomePath), [
    '-c',
    'features.apps=false',
    '-c',
    'features.tool_call_mcp_elicitation=false',
    '-c',
    `skills.config=[${disabledSkillsToml}]`,
  ])
  assert.equal(
    buildDisabledCodexSkillsToml(codexHomePath).includes(unrelatedSkillPath),
    false,
  )
})

test('a missing plugin cache leaves the bundled image skill disabled', () => {
  assert.equal(
    buildDisabledCodexSkillsToml('/codex-home-without-a-plugin-cache'),
    '[{name="imagegen",enabled=false}]',
  )
})
