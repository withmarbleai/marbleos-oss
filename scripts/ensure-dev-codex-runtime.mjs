#!/usr/bin/env node

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import https from 'node:https'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const {
  CODEX_RUNTIME_VERSION,
  NODE_RUNTIME_VERSION,
  NPM_RUNTIME_VERSION,
  PNPM_RUNTIME_VERSION,
  PDFCPU_RUNTIME_VERSION,
} = require('../shared/runtime-versions.cjs')

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..')
const RESOURCE_BIN_DIR = path.join(REPO_ROOT, 'resources', 'bin')
const TOOLCHAIN_BIN_DIR = path.join(REPO_ROOT, 'resources', 'toolchain', 'bin')
const TOOLCHAIN_NODE_MODULES_DIR = path.join(
  REPO_ROOT,
  'resources',
  'toolchain',
  'lib',
  'node_modules',
)

const isWindows = process.platform === 'win32'
if (!(isWindows && process.arch === 'x64') &&
    !(process.platform === 'darwin' && ['arm64', 'x64'].includes(process.arch))) {
  throw new Error(`Unsupported desktop runtime: ${process.platform}-${process.arch}`)
}

function getRuntimePaths() {
  const codexBinaryName = isWindows ? 'codex.exe' : 'codex'
  const codeModeHostBinaryName = isWindows ? 'codex-code-mode-host.exe' : 'codex-code-mode-host'
  const pdfcpuBinaryName = isWindows ? 'pdfcpu.exe' : 'pdfcpu'
  const nodeBinaryName = isWindows ? 'node.exe' : 'node'
  const npxBinaryName = isWindows ? 'npx.cmd' : 'npx'
  const pnpmBinaryName = isWindows ? 'pnpm.cmd' : 'pnpm'
  return {
    codexPath: path.join(REPO_ROOT, 'resources', 'bin', codexBinaryName),
    codeModeHostPath: path.join(REPO_ROOT, 'resources', 'bin', codeModeHostBinaryName),
    pdfcpuPath: path.join(REPO_ROOT, 'resources', 'bin', pdfcpuBinaryName),
    nodePath: path.join(REPO_ROOT, 'resources', 'toolchain', 'bin', nodeBinaryName),
    npxPath: path.join(REPO_ROOT, 'resources', 'toolchain', 'bin', npxBinaryName),
    npxCliPath: path.join(
      REPO_ROOT,
      'resources',
      'toolchain',
      'lib',
      'node_modules',
      'npm',
      'bin',
      'npx-cli.js',
    ),
    pnpmPath: path.join(REPO_ROOT, 'resources', 'toolchain', 'bin', pnpmBinaryName),
    pnpmCliPath: path.join(
      REPO_ROOT,
      'resources',
      'toolchain',
      'lib',
      'node_modules',
      'pnpm',
      'bin',
      'pnpm.cjs',
    ),
  }
}

function fileIsRunnable(filePath) {
  try {
    fs.accessSync(filePath, isWindows ? fs.constants.F_OK : fs.constants.X_OK)
    return true
  } catch {
    return false
  }
}

function fileExists(filePath) {
  try {
    fs.accessSync(filePath, fs.constants.F_OK)
    return true
  } catch {
    return false
  }
}

function readExecutableOutput(command, args) {
  const result = spawnSync(command, args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 10_000,
  })

  if (result.error || (result.status ?? 1) !== 0) {
    return ''
  }

  return String(result.stdout || '').trim()
}

function httpsGet(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          httpsGet(res.headers.location).then(resolve, reject)
          res.resume()
          return
        }

        if (res.statusCode !== 200) {
          res.resume()
          reject(new Error(`Download failed for ${url} with status ${res.statusCode}`))
          return
        }

        resolve(res)
      })
      .on('error', reject)
  })
}

async function downloadFile(url, destPath) {
  const response = await httpsGet(url)

  await new Promise((resolve, reject) => {
    const stream = fs.createWriteStream(destPath)
    response.pipe(stream)
    stream.on('finish', () => {
      stream.close(resolve)
    })
    stream.on('error', reject)
    response.on('error', reject)
  })
}

function runCommand(command, args, description) {
  const result = spawnSync(command, args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  if (result.error) {
    throw result.error
  }

  if ((result.status ?? 1) !== 0) {
    const stderr = String(result.stderr || '').trim()
    const suffix = stderr ? `\n${stderr}` : ''
    throw new Error(`${description} failed with exit ${result.status ?? 1}.${suffix}`)
  }
}

function toPowerShellSingleQuoted(value) {
  return `'${String(value).replaceAll("'", "''")}'`
}

function extractZipArchive(archivePath, destDir) {
  const command =
    `Expand-Archive -LiteralPath ${toPowerShellSingleQuoted(archivePath)} ` +
    `-DestinationPath ${toPowerShellSingleQuoted(destDir)} -Force`
  runCommand(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', command],
    `Extracting ${path.basename(archivePath)}`,
  )
}

function extractTarGzArchive(archivePath, destDir) {
  runCommand('tar', ['-xzf', archivePath, '-C', destDir], `Extracting ${path.basename(archivePath)}`)
}

async function resetRuntimeOutputDirs() {
  await fsp.mkdir(RESOURCE_BIN_DIR, { recursive: true })
  await fsp.mkdir(TOOLCHAIN_BIN_DIR, { recursive: true })
  await fsp.mkdir(TOOLCHAIN_NODE_MODULES_DIR, { recursive: true })

  await Promise.all([
    fsp.rm(path.join(RESOURCE_BIN_DIR, 'codex'), { force: true }),
    fsp.rm(path.join(RESOURCE_BIN_DIR, 'codex.exe'), { force: true }),
    fsp.rm(path.join(RESOURCE_BIN_DIR, 'codex-code-mode-host'), { force: true }),
    fsp.rm(path.join(RESOURCE_BIN_DIR, 'codex-code-mode-host.exe'), { force: true }),
    fsp.rm(path.join(RESOURCE_BIN_DIR, 'pdfcpu'), { force: true }),
    fsp.rm(path.join(RESOURCE_BIN_DIR, 'pdfcpu.exe'), { force: true }),
    fsp.rm(path.join(TOOLCHAIN_NODE_MODULES_DIR, 'npm'), { recursive: true, force: true }),
    fsp.rm(path.join(TOOLCHAIN_NODE_MODULES_DIR, 'pnpm'), { recursive: true, force: true }),
  ])

  const entries = await fsp.readdir(TOOLCHAIN_BIN_DIR, { withFileTypes: true })
  await Promise.all(
    entries
      .filter((entry) => entry.name !== '.gitkeep')
      .map((entry) =>
        fsp.rm(path.join(TOOLCHAIN_BIN_DIR, entry.name), {
          recursive: entry.isDirectory(),
          force: true,
        }),
      ),
  )
}

function findFirstFile(rootDir, predicate) {
  const stack = [rootDir]
  while (stack.length > 0) {
    const currentDir = stack.pop()
    const entries = fs.readdirSync(currentDir, { withFileTypes: true })
    for (const entry of entries) {
      const entryPath = path.join(currentDir, entry.name)
      if (entry.isDirectory()) {
        stack.push(entryPath)
      } else if (entry.isFile() && predicate(entry.name, entryPath)) {
        return entryPath
      }
    }
  }

  return ''
}

async function installRegistryPackage(tmpDir, packageName, version) {
  const archivePath = path.join(tmpDir, `${packageName}.tgz`)
  const extractDir = path.join(tmpDir, packageName)
  await downloadFile(
    `https://registry.npmjs.org/${packageName}/-/${packageName}-${version}.tgz`,
    archivePath,
  )
  await fsp.mkdir(extractDir, { recursive: true })
  extractTarGzArchive(archivePath, extractDir)

  const packageDir = path.join(extractDir, 'package')
  const targetDir = path.join(TOOLCHAIN_NODE_MODULES_DIR, packageName)
  await fsp.rm(targetDir, { recursive: true, force: true })
  await fsp.cp(packageDir, targetDir, { recursive: true })
}

async function writeNodeCliLaunchers(binaryName, packageName, cliRelativePath) {
  const shellPath = path.join(TOOLCHAIN_BIN_DIR, binaryName)
  const cmdPath = path.join(TOOLCHAIN_BIN_DIR, `${binaryName}.cmd`)
  await fsp.writeFile(
    shellPath,
    [
      '#!/usr/bin/env sh',
      'set -eu',
      'DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"',
      'NODE="$DIR/node"',
      'if [ ! -x "$NODE" ]; then',
      '  NODE="$DIR/node.exe"',
      'fi',
      `exec "$NODE" "$DIR/../lib/node_modules/${packageName}/${cliRelativePath}" "$@"`,
      '',
    ].join('\n'),
    { mode: 0o755 },
  )
  await fsp.chmod(shellPath, 0o755)
  await fsp.writeFile(
    cmdPath,
    `@echo off\r\n"%~dp0node.exe" "%~dp0..\\lib\\node_modules\\${packageName}\\${cliRelativePath.replaceAll('/', '\\')}" %*\r\n`,
  )
}

async function installNpmPackage(tmpDir) {
  await installRegistryPackage(tmpDir, 'npm', NPM_RUNTIME_VERSION)
  await writeNodeCliLaunchers('npx', 'npm', 'bin/npx-cli.js')
}

async function installPnpmPackage(tmpDir) {
  await installRegistryPackage(tmpDir, 'pnpm', PNPM_RUNTIME_VERSION)
  await writeNodeCliLaunchers('pnpm', 'pnpm', 'bin/pnpm.cjs')
}

async function installRuntimeBinary(tmpDir, url, destination, matches) {
  const archive = path.join(tmpDir, path.basename(url))
  const extracted = path.join(tmpDir, path.basename(destination))
  await downloadFile(url, archive)
  await fsp.mkdir(extracted)
  if (archive.endsWith('.zip')) {
    extractZipArchive(archive, extracted)
  } else {
    runCommand('tar', ['-xf', archive, '-C', extracted], `Extracting ${path.basename(archive)}`)
  }
  const binary = findFirstFile(extracted, matches)
  if (!binary) {
    throw new Error(`Missing ${path.basename(destination)} in ${url}`)
  }
  await fsp.copyFile(binary, destination)
  if (!isWindows) {
    await fsp.chmod(destination, 0o755)
  }
}

async function bundleRuntime() {
  const tmpDir = await fsp.mkdtemp(path.join(REPO_ROOT, '.codex-runtime-'))
  const { codexPath, codeModeHostPath, pdfcpuPath, nodePath } = getRuntimePaths()
  const cpu = process.arch === 'arm64' ? 'aarch64' : 'x86_64'
  const codexTarget = isWindows ? 'x86_64-pc-windows-msvc.exe' : `${cpu}-apple-darwin`
  const codexBase = `https://github.com/openai/codex/releases/download/rust-v${CODEX_RUNTIME_VERSION}`
  const nodeTarget = isWindows ? 'win-x64.zip' : `darwin-${process.arch}.tar.gz`
  const pdfTarget = isWindows ? 'Windows_x86_64.zip' :
    `Darwin_${process.arch === 'arm64' ? 'arm64' : 'x86_64'}.tar.xz`

  try {
    await resetRuntimeOutputDirs()
    await Promise.all([
      ...[['codex', codexPath], ['codex-code-mode-host', codeModeHostPath]].map(
        ([name, destination]) => installRuntimeBinary(
          tmpDir,
          `${codexBase}/${name}-${codexTarget}.tar.gz`,
          destination,
          (entry) => entry === path.basename(destination) || entry === `${name}-${codexTarget}`,
        ),
      ),
      installRuntimeBinary(
        tmpDir,
        `https://nodejs.org/dist/v${NODE_RUNTIME_VERSION}/node-v${NODE_RUNTIME_VERSION}-${nodeTarget}`,
        nodePath,
        (entry) => entry === path.basename(nodePath),
      ),
      installRuntimeBinary(
        tmpDir,
        `https://github.com/pdfcpu/pdfcpu/releases/download/v${PDFCPU_RUNTIME_VERSION}/pdfcpu_${PDFCPU_RUNTIME_VERSION}_${pdfTarget}`,
        pdfcpuPath,
        (entry) => entry === path.basename(pdfcpuPath),
      ),
      installNpmPackage(tmpDir),
      installPnpmPackage(tmpDir),
    ])
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true })
  }
}

function isBaseRuntimeReady() {
  const { codexPath, codeModeHostPath, pdfcpuPath, nodePath, pnpmPath, pnpmCliPath } = getRuntimePaths()
  if (
    !fileIsRunnable(codexPath) ||
    !fileIsRunnable(codeModeHostPath) ||
    !fileIsRunnable(pdfcpuPath) ||
    !fileIsRunnable(nodePath) ||
    !fileIsRunnable(pnpmPath) ||
    !fileExists(pnpmCliPath)
  ) {
    return false
  }

  const codexVersion = readExecutableOutput(codexPath, ['--version'])
  if (codexVersion !== `codex-cli ${CODEX_RUNTIME_VERSION}`) {
    return false
  }

  const pdfcpuVersion = readExecutableOutput(pdfcpuPath, ['version'])
  if (!pdfcpuVersion.includes(`version: ${PDFCPU_RUNTIME_VERSION}`)) {
    return false
  }

  const nodeVersion = readExecutableOutput(nodePath, ['--version'])
  if (nodeVersion !== `v${NODE_RUNTIME_VERSION}`) {
    return false
  }

  const pnpmVersion = readExecutableOutput(nodePath, [pnpmCliPath, '--version'])
  return pnpmVersion === PNPM_RUNTIME_VERSION
}

function isNpmRuntimeReady() {
  const { nodePath, npxPath, npxCliPath } = getRuntimePaths()
  if (!fileIsRunnable(nodePath) || !fileIsRunnable(npxPath) || !fileExists(npxCliPath)) {
    return false
  }

  return readExecutableOutput(nodePath, [npxCliPath, '--version']) === NPM_RUNTIME_VERSION
}

function isRuntimeReady() {
  return isBaseRuntimeReady() && isNpmRuntimeReady()
}

async function ensureNpmRuntime() {
  const tmpDir = await fsp.mkdtemp(path.join(REPO_ROOT, '.npm-runtime-'))
  try {
    await installNpmPackage(tmpDir)
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true })
  }
}

if (isRuntimeReady()) {
  console.log(
    `[codex-runtime] bundled desktop runtime ready: Codex ${CODEX_RUNTIME_VERSION}, Node ${NODE_RUNTIME_VERSION}, npm/npx ${NPM_RUNTIME_VERSION}, pnpm ${PNPM_RUNTIME_VERSION}, pdfcpu ${PDFCPU_RUNTIME_VERSION}`,
  )
} else if (isBaseRuntimeReady()) {
  console.log(`[codex-runtime] provisioning bundled npm/npx ${NPM_RUNTIME_VERSION}`)
  await ensureNpmRuntime()
  if (!isRuntimeReady()) {
    throw new Error('Bundled npm/npx provisioning completed but npx is not usable.')
  }
} else {
  console.log(
    `[codex-runtime] provisioning bundled desktop runtime: Codex ${CODEX_RUNTIME_VERSION}, Node ${NODE_RUNTIME_VERSION}, npm/npx ${NPM_RUNTIME_VERSION}, pnpm ${PNPM_RUNTIME_VERSION}, pdfcpu ${PDFCPU_RUNTIME_VERSION}`,
  )
  await bundleRuntime()
  if (!isRuntimeReady()) {
    throw new Error('Codex runtime provisioning completed but the bundled runtime is not usable.')
  }
}
