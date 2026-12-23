import assert from 'node:assert/strict'
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import test from 'node:test'
import {
  ensureBundledCodexSkills,
  getBundledCodexSkillMarkerPath,
  getBundledCodexSkillTargetPath,
  getLegacyBundledCodexSkillPath,
} from '../../electron/codex-bundled-skills.mjs'

const TEST_DELAY_ENV_VAR = 'MARBLEOS_E2E_BUNDLED_SKILL_SYNC_DELAY_MS'

test('bundled Codex skills install into both observed skill roots', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'marbleos-codex-skills-'))

  try {
    const codexHomePath = path.join(tempRoot, 'codex-home')
    const sourceRoot = path.join(tempRoot, 'source')
    const sourceSkillPath = path.join(sourceRoot, 'visual-brand-qa')
    const legacySkillPath = getLegacyBundledCodexSkillPath(
      codexHomePath,
      'visual-brand-qa',
    )
    const systemSkillPath = getBundledCodexSkillTargetPath(
      codexHomePath,
      'visual-brand-qa',
    )

    await mkdir(sourceSkillPath, { recursive: true })
    await writeFile(path.join(sourceSkillPath, 'SKILL.md'), 'name: visual-brand-qa\n')
    await mkdir(legacySkillPath, { recursive: true })
    await writeFile(path.join(legacySkillPath, 'SKILL.md'), 'stale\n')
    await mkdir(systemSkillPath, { recursive: true })
    await writeFile(path.join(systemSkillPath, 'SKILL.md'), 'stale\n')

    await ensureBundledCodexSkills({
      codexHomePath,
      sourceRoot,
      skillNames: ['visual-brand-qa'],
    })

    assert.equal(
      await readFile(path.join(legacySkillPath, 'SKILL.md'), 'utf8'),
      'name: visual-brand-qa\n',
    )
    assert.equal(
      await readFile(path.join(systemSkillPath, 'SKILL.md'), 'utf8'),
      'name: visual-brand-qa\n',
    )
    assert.match(
      await readFile(getBundledCodexSkillMarkerPath(legacySkillPath), 'utf8'),
      /"skillName": "visual-brand-qa"/,
    )
    assert.match(
      await readFile(getBundledCodexSkillMarkerPath(systemSkillPath), 'utf8'),
      /"skillName": "visual-brand-qa"/,
    )
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('bundled Codex skill install skips current targets', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'marbleos-codex-skills-skip-'))

  try {
    const codexHomePath = path.join(tempRoot, 'codex-home')
    const sourceRoot = path.join(tempRoot, 'source')
    const sourceSkillPath = path.join(sourceRoot, 'visual-brand-qa')
    const legacySkillPath = getLegacyBundledCodexSkillPath(
      codexHomePath,
      'visual-brand-qa',
    )
    const systemSkillPath = getBundledCodexSkillTargetPath(
      codexHomePath,
      'visual-brand-qa',
    )

    await mkdir(sourceSkillPath, { recursive: true })
    await writeFile(path.join(sourceSkillPath, 'SKILL.md'), 'name: visual-brand-qa\n')

    await ensureBundledCodexSkills({
      codexHomePath,
      sourceRoot,
      skillNames: ['visual-brand-qa'],
    })

    const diagnostics = []
    await ensureBundledCodexSkills({
      codexHomePath,
      sourceRoot,
      skillNames: ['visual-brand-qa'],
      logDiagnostic: (entry) => diagnostics.push(entry),
    })

    const currentTargets = diagnostics.filter((entry) => entry.event === 'target-current')
    assert.equal(currentTargets.length, 2)
    assert.equal(
      diagnostics.some((entry) => entry.event === 'target-install-started'),
      false,
    )
    assert.equal(
      await readFile(path.join(legacySkillPath, 'SKILL.md'), 'utf8'),
      'name: visual-brand-qa\n',
    )
    assert.equal(
      await readFile(path.join(systemSkillPath, 'SKILL.md'), 'utf8'),
      'name: visual-brand-qa\n',
    )
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('bundled Codex skill install replaces a file target', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'marbleos-codex-skills-file-'))

  try {
    const codexHomePath = path.join(tempRoot, 'codex-home')
    const sourceRoot = path.join(tempRoot, 'source')
    const sourceSkillPath = path.join(sourceRoot, 'visual-brand-qa')
    const systemSkillPath = getBundledCodexSkillTargetPath(
      codexHomePath,
      'visual-brand-qa',
    )

    await mkdir(sourceSkillPath, { recursive: true })
    await writeFile(path.join(sourceSkillPath, 'SKILL.md'), 'name: visual-brand-qa\n')
    await mkdir(path.dirname(systemSkillPath), { recursive: true })
    await writeFile(systemSkillPath, 'not a directory\n')

    await ensureBundledCodexSkills({
      codexHomePath,
      sourceRoot,
      skillNames: ['visual-brand-qa'],
    })

    assert.equal(
      await readFile(path.join(systemSkillPath, 'SKILL.md'), 'utf8'),
      'name: visual-brand-qa\n',
    )
    assert.match(
      await readFile(getBundledCodexSkillMarkerPath(systemSkillPath), 'utf8'),
      /"skillName": "visual-brand-qa"/,
    )
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('bundled Codex skill installs reuse an in-flight same-process call', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'marbleos-codex-skills-race-'))
  const originalDelay = process.env[TEST_DELAY_ENV_VAR]

  try {
    process.env[TEST_DELAY_ENV_VAR] = '25'
    const codexHomePath = path.join(tempRoot, 'codex-home')
    const sourceRoot = path.join(tempRoot, 'source')
    const sourceSkillPath = path.join(sourceRoot, 'visual-brand-qa')
    const sourceReferencePath = path.join(sourceSkillPath, 'references')
    const sourceSecondSkillPath = path.join(sourceRoot, 'second-skill')
    const legacySkillPath = getLegacyBundledCodexSkillPath(
      codexHomePath,
      'visual-brand-qa',
    )
    const systemSkillPath = getBundledCodexSkillTargetPath(
      codexHomePath,
      'visual-brand-qa',
    )
    const secondSystemSkillPath = getBundledCodexSkillTargetPath(
      codexHomePath,
      'second-skill',
    )

    await mkdir(sourceReferencePath, { recursive: true })
    await writeFile(path.join(sourceSkillPath, 'SKILL.md'), 'name: visual-brand-qa\n')
    await mkdir(sourceSecondSkillPath, { recursive: true })
    await writeFile(path.join(sourceSecondSkillPath, 'SKILL.md'), 'name: second-skill\n')
    for (let index = 0; index < 80; index += 1) {
      await writeFile(
        path.join(sourceReferencePath, `fixture-${index}.txt`),
        `fixture ${index}\n`,
      )
    }

    await mkdir(legacySkillPath, { recursive: true })
    await writeFile(path.join(legacySkillPath, 'SKILL.md'), 'stale\n')
    await mkdir(systemSkillPath, { recursive: true })
    await writeFile(path.join(systemSkillPath, 'SKILL.md'), 'stale\n')

    const diagnostics = []
    await Promise.all(
      Array.from({ length: 40 }, (_, index) =>
        ensureBundledCodexSkills({
          codexHomePath,
          sourceRoot,
          caller: `unit:${index}`,
          skillNames: ['visual-brand-qa', 'second-skill'],
          logDiagnostic: (entry) => diagnostics.push(entry),
        }),
      ),
    )

    assert.equal(
      await readFile(path.join(legacySkillPath, 'SKILL.md'), 'utf8'),
      'name: visual-brand-qa\n',
    )
    assert.equal(
      await readFile(path.join(systemSkillPath, 'SKILL.md'), 'utf8'),
      'name: visual-brand-qa\n',
    )
    assert.equal(
      await readFile(path.join(systemSkillPath, 'references', 'fixture-79.txt'), 'utf8'),
      'fixture 79\n',
    )
    assert.equal(
      await readFile(path.join(secondSystemSkillPath, 'SKILL.md'), 'utf8'),
      'name: second-skill\n',
    )

    assert.equal(
      diagnostics.some(
        (entry) => entry.event === 'failed' || entry.event === 'target-failed',
      ),
      false,
    )
    assert.equal(
      diagnostics.filter((entry) => entry.event === 'started').length,
      1,
    )
    assert.ok(diagnostics.some((entry) => entry.event === 'in-flight-reused'))
  } finally {
    if (originalDelay === undefined) {
      delete process.env[TEST_DELAY_ENV_VAR]
    } else {
      process.env[TEST_DELAY_ENV_VAR] = originalDelay
    }
    await rm(tempRoot, { recursive: true, force: true })
  }
})
