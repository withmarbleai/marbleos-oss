import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'

const OPENAI_APP_PLUGIN_NAMES = [
  'github',
  'gmail',
  'google-drive',
  'linear',
  'notion',
  'slack',
]

function readDirectoryNames(directoryPath) {
  if (!existsSync(directoryPath)) return []

  return readdirSync(directoryPath, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
}

export function findOpenAiAppPluginSkillPaths(codexHomePath) {
  const pluginCachePath = path.join(
    codexHomePath,
    'plugins',
    'cache',
    'openai-curated-remote',
  )

  return OPENAI_APP_PLUGIN_NAMES.flatMap((pluginName) => {
    const pluginPath = path.join(pluginCachePath, pluginName)

    return readDirectoryNames(pluginPath).flatMap((version) => {
      const skillsPath = path.join(pluginPath, version, 'skills')

      return readDirectoryNames(skillsPath)
        .map((skillName) => path.join(skillsPath, skillName, 'SKILL.md'))
        .filter((skillPath) => existsSync(skillPath))
    })
  }).sort()
}

export function buildDisabledCodexSkillsToml(codexHomePath) {
  const disabledSkills = [
    '{name="imagegen",enabled=false}',
    ...findOpenAiAppPluginSkillPaths(codexHomePath).map(
      (skillPath) => `{path=${JSON.stringify(skillPath)},enabled=false}`,
    ),
  ]

  return `[${disabledSkills.join(',')}]`
}

export function buildCodexRuntimeFeatureArgs(codexHomePath) {
  return [
    '-c',
    'features.apps=false',
    '-c',
    'features.tool_call_mcp_elicitation=false',
    '-c',
    `skills.config=${buildDisabledCodexSkillsToml(codexHomePath)}`,
  ]
}
