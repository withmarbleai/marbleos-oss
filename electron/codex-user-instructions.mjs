import fsp from 'node:fs/promises'
import path from 'node:path'

export const CODEX_SKILL_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const CODEX_SKILL_NAME_MAX_LENGTH = 64
const WINDOWS_RESERVED_SKILL_NAME_PATTERN = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/

export function isDirectCodexUserInstructionSkill(
  skill,
  codexHomePath,
  protectedNames,
) {
  if (
    typeof skill?.name !== 'string' ||
    skill.name.length === 0 ||
    typeof skill?.path !== 'string' ||
    protectedNames.has(skill.name)
  ) {
    return false
  }

  return skill.path === path.join(
    codexHomePath,
    'skills',
    skill.name,
    'SKILL.md',
  )
}

function validateSkillName(skillName) {
  if (
    typeof skillName !== 'string' ||
    skillName.length === 0 ||
    skillName.length > CODEX_SKILL_NAME_MAX_LENGTH ||
    !CODEX_SKILL_NAME_PATTERN.test(skillName)
  ) {
    throw new Error('The instruction skill name is invalid.')
  }

  return skillName
}

function requireInstructionText(value, fieldName) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${fieldName} is required.`)
  }

  return value
}

function createSkillName(instructionName) {
  const validatedName = requireInstructionText(instructionName, 'Instruction name')
  const skillNameParts = []
  const encodedNameParts = []
  let asciiPart = ''

  function finishAsciiPart() {
    if (asciiPart) {
      skillNameParts.push(asciiPart)
      asciiPart = ''
    }
  }

  for (const character of validatedName.normalize('NFKD').toLowerCase()) {
    if (!/\s/u.test(character)) {
      encodedNameParts.push(`u${character.codePointAt(0).toString(16)}`)
    }

    if (/[a-z0-9]/.test(character)) {
      asciiPart += character
      continue
    }

    if (/\p{Mark}/u.test(character)) {
      continue
    }

    finishAsciiPart()
    if (
      character.codePointAt(0) > 0x7f &&
      /[\p{Letter}\p{Number}\p{Symbol}]/u.test(character)
    ) {
      skillNameParts.push(`u${character.codePointAt(0).toString(16)}`)
    }
  }
  finishAsciiPart()

  let skillName = (skillNameParts.length ? skillNameParts : encodedNameParts)
    .join('-')
    .slice(0, CODEX_SKILL_NAME_MAX_LENGTH)
    .replace(/-+$/g, '')

  if (!skillName) {
    throw new Error('Instruction name must include at least one letter, number, or symbol.')
  }

  if (WINDOWS_RESERVED_SKILL_NAME_PATTERN.test(skillName)) {
    skillName += '-skill'
  }

  return skillName
}

function parseFrontmatterString(value) {
  const trimmedValue = value.trim()
  if (trimmedValue.startsWith('"')) {
    try {
      const parsedValue = JSON.parse(trimmedValue)
      return typeof parsedValue === 'string' ? parsedValue : null
    } catch {
      return null
    }
  }

  if (trimmedValue.startsWith("'") && trimmedValue.endsWith("'")) {
    return trimmedValue.slice(1, -1).replaceAll("''", "'")
  }

  return trimmedValue
}

export function parseCodexInstructionFile(contents) {
  if (typeof contents !== 'string') {
    return null
  }

  const frontmatterMatch = contents.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
  if (!frontmatterMatch) {
    return null
  }

  const fields = new Map()
  const metadata = new Map()
  let activeSection = null
  for (const line of frontmatterMatch[1].split(/\r?\n/)) {
    const fieldMatch = line.match(/^([a-zA-Z_][a-zA-Z0-9_-]*):\s*(.*)$/)
    if (fieldMatch) {
      activeSection = fieldMatch[2] ? null : fieldMatch[1]
      fields.set(fieldMatch[1], parseFrontmatterString(fieldMatch[2]))
      continue
    }

    const nestedFieldMatch = line.match(/^\s+([a-zA-Z_][a-zA-Z0-9_-]*):\s*(.*)$/)
    if (activeSection === 'metadata' && nestedFieldMatch) {
      metadata.set(nestedFieldMatch[1], parseFrontmatterString(nestedFieldMatch[2]))
    }
  }

  const skillName = fields.get('name')
  const description = fields.get('description')
  if (typeof skillName !== 'string' || typeof description !== 'string') {
    return null
  }

  const savedName = metadata.get('marble-instruction-name')
  const name = typeof savedName === 'string' && savedName.trim() ? savedName : skillName
  const playbook = contents.slice(frontmatterMatch[0].length).replace(/^\r?\n/, '')
  return { skillName, name, description, playbook }
}

export function buildCodexInstructionFile({ skillName, name, description, playbook }) {
  const validatedSkillName = validateSkillName(skillName)
  const validatedName = requireInstructionText(name, 'Instruction name')
  const validatedDescription = requireInstructionText(description, 'Description')
  const validatedPlaybook = requireInstructionText(playbook, 'Playbook')

  return [
    '---',
    `name: ${validatedSkillName}`,
    `description: ${JSON.stringify(validatedDescription)}`,
    'metadata:',
    `  marble-instruction-name: ${JSON.stringify(validatedName)}`,
    '---',
    '',
    validatedPlaybook,
  ].join('\n')
}

function getInstructionsRoot(codexHomePath) {
  return path.join(codexHomePath, 'skills')
}

function getInstructionPath(codexHomePath, skillName) {
  return path.join(getInstructionsRoot(codexHomePath), validateSkillName(skillName))
}

function isProtectedSkillName(skillName, protectedNames) {
  return protectedNames instanceof Set && protectedNames.has(skillName)
}

export async function listCodexUserInstructions({
  codexHomePath,
  protectedNames = new Set(),
  logWarning = () => {},
}) {
  const instructionsRoot = getInstructionsRoot(codexHomePath)
  let entries

  try {
    entries = await fsp.readdir(instructionsRoot, { withFileTypes: true })
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return []
    }
    throw error
  }

  const instructions = []
  for (const entry of entries) {
    if (
      !entry.isDirectory() ||
      !CODEX_SKILL_NAME_PATTERN.test(entry.name) ||
      entry.name.length > CODEX_SKILL_NAME_MAX_LENGTH ||
      isProtectedSkillName(entry.name, protectedNames)
    ) {
      continue
    }

    const skillPath = path.join(instructionsRoot, entry.name, 'SKILL.md')
    try {
      const contents = await fsp.readFile(skillPath, 'utf8')
      const instruction = parseCodexInstructionFile(contents)
      if (!instruction || instruction.skillName !== entry.name) {
        logWarning({
          event: 'instruction-skipped',
          name: entry.name,
          reason: instruction ? 'name-mismatch' : 'invalid-skill-file',
        })
        continue
      }

      instructions.push(instruction)
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        logWarning({
          event: 'instruction-skipped',
          name: entry.name,
          reason: 'read-failed',
          message: error instanceof Error ? error.message : String(error),
        })
      }
    }
  }

  return instructions.sort((left, right) => left.name.localeCompare(right.name))
}

export async function createCodexUserInstruction({
  codexHomePath,
  instruction,
  protectedNames = new Set(),
}) {
  const skillName = createSkillName(instruction?.name)
  if (isProtectedSkillName(skillName, protectedNames)) {
    throw new Error('An instruction with this name is managed by Marble.')
  }

  const contents = buildCodexInstructionFile({
    skillName,
    name: instruction?.name,
    description: instruction?.description,
    playbook: instruction?.playbook,
  })
  const instructionsRoot = getInstructionsRoot(codexHomePath)
  const instructionPath = getInstructionPath(codexHomePath, skillName)

  await fsp.mkdir(instructionsRoot, { recursive: true })
  try {
    await fsp.mkdir(instructionPath)
  } catch (error) {
    if (error?.code === 'EEXIST') {
      throw new Error('An instruction with this name already exists.')
    }
    throw error
  }

  try {
    await fsp.writeFile(path.join(instructionPath, 'SKILL.md'), contents, {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600,
    })
  } catch (error) {
    await fsp.rm(instructionPath, { recursive: true, force: true })
    throw error
  }

  return {
    skillName,
    name: instruction.name,
    description: instruction.description,
    playbook: instruction.playbook,
  }
}

async function readCodexUserInstruction(codexHomePath, skillName) {
  const instructionPath = getInstructionPath(codexHomePath, skillName)
  const skillPath = path.join(instructionPath, 'SKILL.md')
  let contents

  try {
    contents = await fsp.readFile(skillPath, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
      throw new Error('These instructions no longer exist.')
    }
    throw error
  }

  const instruction = parseCodexInstructionFile(contents)
  if (!instruction || instruction.skillName !== skillName) {
    throw new Error('The instruction folder and SKILL.md name do not match.')
  }

  return { instructionPath, instruction }
}

export async function updateCodexUserInstruction({
  codexHomePath,
  skillName,
  instruction,
  protectedNames = new Set(),
}) {
  const previousSkillName = validateSkillName(skillName)
  if (isProtectedSkillName(previousSkillName, protectedNames)) {
    throw new Error('These instructions are managed by Marble and cannot be edited.')
  }

  const { instructionPath: previousInstructionPath } = await readCodexUserInstruction(
    codexHomePath,
    previousSkillName,
  )
  const nextSkillName = createSkillName(instruction?.name)
  if (isProtectedSkillName(nextSkillName, protectedNames)) {
    throw new Error('An instruction with this name is managed by Marble.')
  }

  const contents = buildCodexInstructionFile({
    skillName: nextSkillName,
    name: instruction?.name,
    description: instruction?.description,
    playbook: instruction?.playbook,
  })

  if (nextSkillName === previousSkillName) {
    await fsp.writeFile(path.join(previousInstructionPath, 'SKILL.md'), contents, {
      encoding: 'utf8',
      mode: 0o600,
    })
  } else {
    const nextInstructionPath = getInstructionPath(codexHomePath, nextSkillName)
    try {
      await fsp.lstat(nextInstructionPath)
      throw new Error('An instruction with this name already exists.')
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        throw error
      }
    }

    await fsp.rename(previousInstructionPath, nextInstructionPath)
    try {
      await fsp.writeFile(path.join(nextInstructionPath, 'SKILL.md'), contents, {
        encoding: 'utf8',
        mode: 0o600,
      })
    } catch (error) {
      await fsp.rename(nextInstructionPath, previousInstructionPath)
      throw error
    }
  }

  return {
    skillName: nextSkillName,
    name: instruction.name,
    description: instruction.description,
    playbook: instruction.playbook,
  }
}

export async function deleteCodexUserInstruction({
  codexHomePath,
  skillName,
  protectedNames = new Set(),
}) {
  const validatedSkillName = validateSkillName(skillName)
  if (isProtectedSkillName(validatedSkillName, protectedNames)) {
    throw new Error('These instructions are managed by Marble and cannot be deleted.')
  }

  const { instructionPath } = await readCodexUserInstruction(
    codexHomePath,
    validatedSkillName,
  )

  await fsp.rm(instructionPath, { recursive: true })
  return { skillName: validatedSkillName, deleted: true }
}
