import { spawn } from 'node:child_process'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export const MARBLEOS_NODE_PACKAGE_CACHE_DIR_ENV_VAR =
  'MARBLEOS_NODE_PACKAGE_CACHE_DIR'
export const MARBLEOS_NODE_MODULES_PATH_ENV_VAR = 'MARBLEOS_NODE_MODULES_PATH'
export const MARBLEOS_NODE_REQUIRE_FROM_ENV_VAR = 'MARBLEOS_NODE_REQUIRE_FROM'
export const MARBLEOS_BUNDLED_PNPM_PATH_ENV_VAR = 'MARBLEOS_BUNDLED_PNPM_PATH'
export const MARBLEOS_BUNDLED_PDFCPU_PATH_ENV_VAR =
  'MARBLEOS_BUNDLED_PDFCPU_PATH'

const DEFAULT_INSTALL_TIMEOUT_MS = 8 * 60 * 1000
const VERSION_PROBE_TIMEOUT_MS = 10_000
const MAX_COMMAND_OUTPUT_CHARS = 60_000

let packageInstallQueue = Promise.resolve()

export function buildBundledNpxLaunch({
  platform,
  nodePath,
  npxPath,
  npxCliPath,
}) {
  return platform === 'win32'
    ? { command: nodePath, argsPrefix: [npxCliPath] }
    : { command: npxPath, argsPrefix: [] }
}

function pathExists(filePath) {
  return fsp.access(filePath).then(
    () => true,
    () => false,
  )
}

function truncateOutput(text) {
  if (text.length <= MAX_COMMAND_OUTPUT_CHARS) {
    return text
  }

  const omitted = text.length - MAX_COMMAND_OUTPUT_CHARS
  return `${text.slice(-MAX_COMMAND_OUTPUT_CHARS)}\n[truncated ${omitted} characters]`
}

function runCommand(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env,
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    let settled = false
    const timeoutMs = options.timeoutMs ?? DEFAULT_INSTALL_TIMEOUT_MS
    const timer = setTimeout(() => {
      if (settled) {
        return
      }
      settled = true
      child.kill('SIGTERM')
      reject(new Error(`Command timed out after ${timeoutMs}ms: ${command}`))
    }, timeoutMs)

    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString('utf8')
      stdout = truncateOutput(stdout)
    })
    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString('utf8')
      stderr = truncateOutput(stderr)
    })
    child.on('error', (error) => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      if (code === 0) {
        resolve({ stdout: stdout.trim(), stderr: stderr.trim() })
        return
      }

      reject(
        new Error(
          `Command failed with exit ${code ?? 'unknown'}: ${command}\n${stderr || stdout}`,
        ),
      )
    })
  })
}

function defaultPackageCacheDir() {
  return path.join(os.homedir(), '.marbleos', 'codex-node-packages')
}

function inferPnpmCliPathFromNodePath(nodePath) {
  const nodeBinDir = path.dirname(nodePath || '')
  if (!nodeBinDir || nodeBinDir === '.') {
    return ''
  }
  return path.resolve(
    nodeBinDir,
    '..',
    'lib',
    'node_modules',
    'pnpm',
    'bin',
    'pnpm.cjs',
  )
}

export function getDefaultNodePackageRuntimePaths(env = process.env) {
  const nodePath =
    typeof env.MARBLEOS_BUNDLED_NODE_PATH === 'string'
      ? env.MARBLEOS_BUNDLED_NODE_PATH
      : ''
  const pnpmCliPath =
    typeof env[MARBLEOS_BUNDLED_PNPM_PATH_ENV_VAR] === 'string' &&
    env[MARBLEOS_BUNDLED_PNPM_PATH_ENV_VAR]
      ? env[MARBLEOS_BUNDLED_PNPM_PATH_ENV_VAR]
      : inferPnpmCliPathFromNodePath(nodePath)
  const pdfcpuPath =
    typeof env[MARBLEOS_BUNDLED_PDFCPU_PATH_ENV_VAR] === 'string'
      ? env[MARBLEOS_BUNDLED_PDFCPU_PATH_ENV_VAR]
      : ''
  const packageCacheDir = path.resolve(
    typeof env[MARBLEOS_NODE_PACKAGE_CACHE_DIR_ENV_VAR] === 'string' &&
      env[MARBLEOS_NODE_PACKAGE_CACHE_DIR_ENV_VAR]
      ? env[MARBLEOS_NODE_PACKAGE_CACHE_DIR_ENV_VAR]
      : defaultPackageCacheDir(),
  )
  const nodeModulesPath = path.join(packageCacheDir, 'node_modules')
  const packageJsonPath = path.join(packageCacheDir, 'package.json')

  return {
    nodePath,
    pnpmCliPath,
    pdfcpuPath,
    packageCacheDir,
    packageJsonPath,
    nodeModulesPath,
    pnpmStorePath: path.join(packageCacheDir, '.pnpm-store'),
    requireFrom: packageJsonPath,
  }
}

export function normalizeNodePackageSpec(value) {
  const spec = typeof value === 'string' ? value.trim() : ''
  if (!spec) {
    throw new Error('Package spec must not be empty.')
  }
  if (/[\s\x00-\x1f\x7f]/.test(spec)) {
    throw new Error(`Package spec must not contain whitespace or control characters: ${spec}`)
  }
  if (spec.startsWith('-')) {
    throw new Error(`Package spec must not start with "-": ${spec}`)
  }
  return spec
}

export function normalizeNodePackageSpecs(values) {
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error('At least one package spec is required.')
  }
  return Array.from(new Set(values.map(normalizeNodePackageSpec)))
}

async function readJsonFile(filePath) {
  try {
    return JSON.parse(await fsp.readFile(filePath, 'utf8'))
  } catch {
    return null
  }
}

async function ensurePackageCacheManifest(paths) {
  await fsp.mkdir(paths.packageCacheDir, { recursive: true })
  const existing = await readJsonFile(paths.packageJsonPath)
  if (existing && typeof existing === 'object') {
    return existing
  }

  const manifest = {
    name: 'marbleos-codex-node-packages',
    private: true,
    version: '0.0.0',
    type: 'commonjs',
    dependencies: {},
  }
  await fsp.writeFile(paths.packageJsonPath, `${JSON.stringify(manifest, null, 2)}\n`)
  return manifest
}

async function readPackageVersion(nodeModulesPath, packageName) {
  const packageJsonPath = path.join(nodeModulesPath, ...packageName.split('/'), 'package.json')
  const manifest = await readJsonFile(packageJsonPath)
  return typeof manifest?.version === 'string' ? manifest.version : null
}

async function probeVersion(command, args, options = {}) {
  try {
    const result = await runCommand(command, args, {
      ...options,
      timeoutMs: VERSION_PROBE_TIMEOUT_MS,
    })
    return result.stdout || null
  } catch {
    return null
  }
}

export function buildNodePackageRuntimeUsage(paths) {
  const requireFromJson = JSON.stringify(paths.requireFrom)
  return {
    environment: {
      NODE_PATH: paths.nodeModulesPath,
      [MARBLEOS_NODE_PACKAGE_CACHE_DIR_ENV_VAR]: paths.packageCacheDir,
      [MARBLEOS_NODE_MODULES_PATH_ENV_VAR]: paths.nodeModulesPath,
      [MARBLEOS_NODE_REQUIRE_FROM_ENV_VAR]: paths.requireFrom,
    },
    commonJs:
      "const { createRequire } = require('node:module')\n" +
      `const requireFromMarble = createRequire(${requireFromJson})\n` +
      "const pkg = requireFromMarble('package-name')",
    esm:
      "import { createRequire } from 'node:module'\n" +
      `const requireFromMarble = createRequire(${requireFromJson})\n` +
      "const pkg = requireFromMarble('package-name')",
  }
}

function buildBundledBinariesRuntimeInfo(paths, pdfcpuAvailable, pdfcpuVersion) {
  return {
    pdfcpu: {
      path: paths.pdfcpuPath,
      available: pdfcpuAvailable,
      version: pdfcpuVersion,
      usage: paths.pdfcpuPath
        ? `${paths.pdfcpuPath} extract -mode font input.pdf output-dir`
        : null,
    },
  }
}

export async function readNodePackageRuntimeInfo(
  paths = getDefaultNodePackageRuntimePaths(),
) {
  const manifest = await readJsonFile(paths.packageJsonPath)
  const dependencyNames = Object.keys(
    manifest && typeof manifest.dependencies === 'object'
      ? manifest.dependencies
      : {},
  ).sort()
  const installedPackages = []
  for (const name of dependencyNames) {
    installedPackages.push({
      name,
      requested: manifest.dependencies[name],
      version: await readPackageVersion(paths.nodeModulesPath, name),
    })
  }
  const pdfcpuAvailable = paths.pdfcpuPath ? await pathExists(paths.pdfcpuPath) : false
  const pdfcpuVersion = paths.pdfcpuPath
    ? await probeVersion(paths.pdfcpuPath, ['version'])
    : null

  return {
    nodePath: paths.nodePath,
    pnpmCliPath: paths.pnpmCliPath,
    bundledBinaries: buildBundledBinariesRuntimeInfo(
      paths,
      pdfcpuAvailable,
      pdfcpuVersion,
    ),
    packageCacheDir: paths.packageCacheDir,
    packageJsonPath: paths.packageJsonPath,
    nodeModulesPath: paths.nodeModulesPath,
    requireFrom: paths.requireFrom,
    pnpmStorePath: paths.pnpmStorePath,
    nodeAvailable: paths.nodePath ? await pathExists(paths.nodePath) : false,
    pnpmAvailable: paths.pnpmCliPath ? await pathExists(paths.pnpmCliPath) : false,
    cacheReady: await pathExists(paths.packageJsonPath),
    nodeVersion: paths.nodePath ? await probeVersion(paths.nodePath, ['--version']) : null,
    pnpmVersion:
      paths.nodePath && paths.pnpmCliPath
        ? await probeVersion(paths.nodePath, [paths.pnpmCliPath, '--version'])
        : null,
    installedPackages,
    usage: buildNodePackageRuntimeUsage(paths),
  }
}

async function installNodePackages({
  packages,
  paths = getDefaultNodePackageRuntimePaths(),
  timeoutMs = DEFAULT_INSTALL_TIMEOUT_MS,
} = {}) {
  const packageSpecs = normalizeNodePackageSpecs(packages)
  if (!paths.nodePath || !(await pathExists(paths.nodePath))) {
    throw new Error(`Bundled Node is not available at: ${paths.nodePath || '(not configured)'}`)
  }
  if (!paths.pnpmCliPath || !(await pathExists(paths.pnpmCliPath))) {
    throw new Error(`Bundled pnpm is not available at: ${paths.pnpmCliPath || '(not configured)'}`)
  }

  await ensurePackageCacheManifest(paths)
  await fsp.mkdir(paths.pnpmStorePath, { recursive: true })
  const env = {
    ...process.env,
    NODE_PATH: paths.nodeModulesPath,
    [MARBLEOS_NODE_PACKAGE_CACHE_DIR_ENV_VAR]: paths.packageCacheDir,
    [MARBLEOS_NODE_MODULES_PATH_ENV_VAR]: paths.nodeModulesPath,
    [MARBLEOS_NODE_REQUIRE_FROM_ENV_VAR]: paths.requireFrom,
  }
  const installResult = await runCommand(
    paths.nodePath,
    [
      paths.pnpmCliPath,
      'add',
      '--dir',
      paths.packageCacheDir,
      '--store-dir',
      paths.pnpmStorePath,
      '--ignore-workspace',
      '--config.confirmModulesPurge=false',
      ...packageSpecs,
    ],
    {
      cwd: paths.packageCacheDir,
      env,
      timeoutMs,
    },
  )

  return {
    requestedPackages: packageSpecs,
    installOutput: installResult.stdout || installResult.stderr,
    runtime: await readNodePackageRuntimeInfo(paths),
  }
}

export async function ensureNodePackages(options = {}) {
  const installPromise = packageInstallQueue
    .catch(() => {})
    .then(() => installNodePackages(options))
  packageInstallQueue = installPromise.catch(() => {})
  return installPromise
}
