import {
  accessSync,
  chmodSync,
  constants,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const repoRoot = path.resolve(__dirname, '..')
const proxySourceDir = path.join(repoRoot, 'tools', 'codex-claude-proxy')

function canExecute(filePath) {
  if (!filePath) {
    return false
  }

  try {
    accessSync(filePath, constants.X_OK)
    return true
  } catch {
    return false
  }
}

function resolveExecutableOnPath(command) {
  const normalized = typeof command === 'string' ? command.trim() : ''
  if (!normalized) {
    return ''
  }

  const pathValue = process.env.PATH || ''
  const extensions =
    process.platform === 'win32'
      ? (process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD')
          .split(';')
          .map((entry) => entry.trim())
          .filter(Boolean)
      : ['']
  const needsWindowsExtension =
    process.platform === 'win32' && path.extname(normalized).length === 0

  for (const directory of pathValue.split(path.delimiter)) {
    const trimmedDirectory = directory.trim()
    if (!trimmedDirectory) {
      continue
    }

    const candidatePaths = needsWindowsExtension
      ? extensions.map((extension) => path.join(trimmedDirectory, `${normalized}${extension}`))
      : [path.join(trimmedDirectory, normalized)]

    for (const candidatePath of candidatePaths) {
      if (canExecute(candidatePath)) {
        return candidatePath
      }
    }
  }

  return ''
}

function resolveGoBinary() {
  const configured = [process.env.GO_BINARY, process.env.GO]
    .filter((value) => typeof value === 'string')
    .map((value) => value.trim())
    .filter(Boolean)

  for (const candidate of configured) {
    if (path.isAbsolute(candidate) || candidate.includes(path.sep)) {
      if (canExecute(candidate)) {
        return candidate
      }

      throw new Error(
        `Configured Go binary was not found or is not executable: ${candidate}. Set GO_BINARY to a valid Go executable.`,
      )
    }

    const resolved = resolveExecutableOnPath(candidate)
    if (resolved) {
      return resolved
    }

    throw new Error(
      `Configured Go command was not found on PATH: ${candidate}. Set GO_BINARY to an absolute path if Go is installed outside your shell PATH.`,
    )
  }

  const pathResolved = resolveExecutableOnPath('go')
  if (pathResolved) {
    return pathResolved
  }

  const homeDirectory = os.homedir()
  const fallbacks = [
    process.platform === 'win32' ? 'C:\\Program Files\\Go\\bin\\go.exe' : '',
    process.platform === 'darwin' ? '/usr/local/go/bin/go' : '',
    process.platform === 'darwin' ? '/opt/homebrew/bin/go' : '',
    homeDirectory ? path.join(homeDirectory, '.local', 'bin', 'go') : '',
    homeDirectory ? path.join(homeDirectory, 'go', 'bin', 'go') : '',
    '/tmp/go/bin/go',
  ].filter(Boolean)

  for (const candidate of fallbacks) {
    if (canExecute(candidate)) {
      return candidate
    }
  }

  throw new Error(
    [
      'Go toolchain not found.',
      'Install Go and make `go` available on PATH, or set GO_BINARY=/absolute/path/to/go.',
      'Checked PATH plus common locations such as /usr/local/go/bin/go, /opt/homebrew/bin/go, and /tmp/go/bin/go.',
    ].join(' '),
  )
}

const args = process.argv.slice(2)
let goos = ''
let goarch = ''

for (let index = 0; index < args.length; index += 1) {
  const value = args[index]
  if (value === '--goos') {
    goos = args[index + 1] || ''
    index += 1
    continue
  }

  if (value === '--goarch') {
    goarch = args[index + 1] || ''
    index += 1
  }
}

const env = {
  ...process.env,
}

if (goos) {
  env.GOOS = goos
}

if (goarch) {
  env.GOARCH = goarch
}

if (!env.CGO_ENABLED) {
  env.CGO_ENABLED = '0'
}

const outputDir = path.join(repoRoot, 'resources', 'bin')
mkdirSync(outputDir, { recursive: true })

const effectiveGoos = env.GOOS || (process.platform === 'win32' ? 'windows' : process.platform)
const outputName = effectiveGoos === 'windows' ? 'codex-claude-proxy.exe' : 'codex-claude-proxy'
const outputPath = path.join(outputDir, outputName)
let goBinary = ''

try {
  goBinary = resolveGoBinary()
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
}

const cachePath = path.join(repoRoot, 'node_modules', '.cache', 'marbleos', `${outputName}-build.json`)
const goEnvironment = spawnSync(goBinary, ['env', '-json', 'GOOS', 'GOARCH', 'GOVERSION', 'GOFLAGS', 'CGO_ENABLED', 'GOEXPERIMENT', 'GOAMD64', 'GOARM', 'GOARM64', 'GOWORK'], {
  cwd: proxySourceDir,
  env: env.GOARCH === 'universal' ? { ...env, GOARCH: 'arm64' } : env,
  encoding: 'utf8',
})
if (goEnvironment.error || goEnvironment.status !== 0) {
  console.error(goEnvironment.error?.message || goEnvironment.stderr || 'Could not read Go build settings.')
  process.exit(1)
}

const sourceHash = createHash('sha256')
sourceHash.update(readFileSync(__filename))
sourceHash.update(goEnvironment.stdout)
sourceHash.update(env.GOARCH || '')
for (const entry of readdirSync(proxySourceDir, { recursive: true }).sort()) {
  if ((entry.endsWith('.go') && !entry.endsWith('_test.go')) || ['go.mod', 'go.sum'].includes(entry)) {
    sourceHash.update(entry)
    sourceHash.update(readFileSync(path.join(proxySourceDir, entry)))
  }
}
const inputHash = sourceHash.digest('hex')
const binaryHash = () => createHash('sha256').update(readFileSync(outputPath)).digest('hex')
if (args.includes('--if-needed') && existsSync(cachePath) && canExecute(outputPath)) {
  const cached = JSON.parse(readFileSync(cachePath, 'utf8'))
  if (cached.inputHash === inputHash && cached.binaryHash === binaryHash()) {
    console.log('Codex provider proxy is current.')
    process.exit(0)
  }
}

function runGoBuild(buildEnv, buildOutputPath, targetLabel) {
  const result = spawnSync(goBinary, ['build', '-o', buildOutputPath, '.'], {
    cwd: proxySourceDir,
    env: buildEnv,
    stdio: 'inherit',
  })

  if (result.error) {
    console.error(`Failed to execute ${goBinary}: ${result.error.message}`)
    process.exit(1)
  }

  if ((result.status ?? 1) !== 0) {
    console.error(`Failed to build Claude proxy for ${targetLabel}.`)
    process.exit(result.status ?? 1)
  }
}

function runLipoCreate(leftPath, rightPath, universalOutputPath) {
  const result = spawnSync(
    'lipo',
    ['-create', '-output', universalOutputPath, leftPath, rightPath],
    {
      cwd: repoRoot,
      stdio: 'inherit',
    },
  )

  if (result.error) {
    console.error(`Failed to execute lipo: ${result.error.message}`)
    process.exit(1)
  }

  if ((result.status ?? 1) !== 0) {
    console.error('Failed to create universal Claude proxy binary.')
    process.exit(result.status ?? 1)
  }
}

if (effectiveGoos === 'darwin' && env.GOARCH === 'universal') {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), 'marble-claude-proxy-'))
  try {
    const arm64OutputPath = path.join(tempDir, 'codex-claude-proxy-arm64')
    const x64OutputPath = path.join(tempDir, 'codex-claude-proxy-x64')

    runGoBuild(
      { ...env, GOARCH: 'arm64' },
      arm64OutputPath,
      'darwin/arm64',
    )
    runGoBuild(
      { ...env, GOARCH: 'amd64' },
      x64OutputPath,
      'darwin/amd64',
    )
    runLipoCreate(arm64OutputPath, x64OutputPath, outputPath)
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }
} else {
  runGoBuild(env, outputPath, `${effectiveGoos}/${env.GOARCH || process.arch}`)
}

if (existsSync(outputPath) && effectiveGoos !== 'windows') {
  chmodSync(outputPath, 0o755)
}

mkdirSync(path.dirname(cachePath), { recursive: true })
writeFileSync(cachePath, JSON.stringify({ inputHash, binaryHash: binaryHash() }) + '\n')
console.log(`Built Claude proxy: ${outputPath}`)
