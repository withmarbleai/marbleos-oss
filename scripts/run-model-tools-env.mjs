#!/usr/bin/env node
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const REPO_ROOT = path.resolve(__dirname, '..')
const DEFAULT_ENV_FILE = path.join(REPO_ROOT, 'model-tools.env.local')

function parseArgs(argv) {
  const passthroughArgs = []
  let envFile = process.env.MARBLEOS_TEST_ENV_FILE || DEFAULT_ENV_FILE

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--env-file') {
      index += 1
      envFile = argv[index]
      continue
    }

    if (arg.startsWith('--env-file=')) {
      envFile = arg.slice('--env-file='.length)
      continue
    }

    passthroughArgs.push(arg)
  }

  return {
    envFile: path.resolve(REPO_ROOT, envFile),
    passthroughArgs,
  }
}

function stripOptionalQuotes(value) {
  if (value.length < 2) {
    return value
  }

  const first = value[0]
  const last = value[value.length - 1]
  if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
    return value.slice(1, -1)
  }

  return value
}

function parseEnvFile(filePath) {
  const contents = fs.readFileSync(filePath, 'utf8')
  const parsed = {}

  for (const [lineIndex, rawLine] of contents.split(/\r?\n/).entries()) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) {
      continue
    }

    const assignment = line.startsWith('export ') ? line.slice('export '.length).trim() : line
    const equalsIndex = assignment.indexOf('=')
    if (equalsIndex === -1) {
      throw new Error(`Invalid env assignment on line ${lineIndex + 1} in ${filePath}.`)
    }

    const key = assignment.slice(0, equalsIndex).trim()
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      throw new Error(`Invalid env key "${key}" on line ${lineIndex + 1} in ${filePath}.`)
    }

    const value = stripOptionalQuotes(assignment.slice(equalsIndex + 1).trim())
    parsed[key] = value
  }

  return parsed
}

function run() {
  const { envFile, passthroughArgs } = parseArgs(process.argv.slice(2))
  if (!fs.existsSync(envFile)) {
    throw new Error(
      `Model/tool env file not found at ${envFile}. Copy model-tools.env.example to model-tools.env.local and fill in the values you need.`,
    )
  }

  const fileEnv = parseEnvFile(envFile)
  const child = spawn(
    process.execPath,
    [path.join(REPO_ROOT, 'tests', 'integration', 'model-tools.integration.mjs'), ...passthroughArgs],
    {
      cwd: REPO_ROOT,
      env: {
        ...fileEnv,
        ...process.env,
      },
      stdio: 'inherit',
    },
  )

  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal)
      return
    }

    process.exit(code ?? 1)
  })
}

try {
  run()
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
}
