import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..')
const CACHE_VERSION = 1
const CACHE_PATH = path.join(
  REPO_ROOT,
  'node_modules',
  '.cache',
  'marbleos',
  'electron-native-rebuild.json',
)
const NATIVE_MODULES = [
  {
    name: 'better-sqlite3',
    binaryPath: path.join(
      'node_modules',
      'better-sqlite3',
      'build',
      'Release',
      'better_sqlite3.node',
    ),
  },
]

const electronVersion = require('electron/package.json').version
const rebuildMainPath = require.resolve('@electron/rebuild')
const rebuildCliPath = path.join(path.dirname(rebuildMainPath), 'cli.js')
const forceRebuild = process.argv.includes('--force')

function readPackageVersion(packageName) {
  const packageJsonPath = path.join(REPO_ROOT, 'node_modules', packageName, 'package.json')
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'))

  if (typeof packageJson.version !== 'string' || packageJson.version.length === 0) {
    throw new Error(`Unable to read version from ${packageJsonPath}.`)
  }

  return packageJson.version
}

function readNativeBinaryStats() {
  const binaryStats = []

  for (const nativeModule of NATIVE_MODULES) {
    const absoluteBinaryPath = path.join(REPO_ROOT, nativeModule.binaryPath)

    let stats
    try {
      stats = fs.statSync(absoluteBinaryPath, { bigint: true })
    } catch (error) {
      if (error?.code === 'ENOENT') {
        return null
      }

      throw error
    }

    if (!stats.isFile() || stats.size === 0n) {
      return null
    }

    binaryStats.push({
      name: nativeModule.name,
      binaryPath: nativeModule.binaryPath,
      size: stats.size.toString(),
      mtimeNs: stats.mtimeNs.toString(),
    })
  }

  return binaryStats
}

function createCachePayload() {
  const binaryStats = readNativeBinaryStats()
  if (!binaryStats) {
    return null
  }

  return {
    cacheVersion: CACHE_VERSION,
    platform: process.platform,
    arch: process.env.npm_config_arch || process.arch,
    electronVersion,
    modules: NATIVE_MODULES.map((nativeModule) => ({
      name: nativeModule.name,
      version: readPackageVersion(nativeModule.name),
    })),
    binaryStats,
  }
}

function readCachePayload() {
  try {
    return JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'))
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return null
    }

    console.warn(`[electron-native] ignoring unreadable rebuild cache: ${error.message}`)
    return null
  }
}

function writeCachePayload(cachePayload) {
  fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true })
  fs.writeFileSync(`${CACHE_PATH}.tmp`, `${JSON.stringify(cachePayload, null, 2)}\n`)
  fs.renameSync(`${CACHE_PATH}.tmp`, CACHE_PATH)
}

function payloadsMatch(left, right) {
  return JSON.stringify(left) === JSON.stringify(right)
}

function getNativeModuleLabel() {
  return NATIVE_MODULES.map((nativeModule) => nativeModule.name).join(', ')
}

const currentCachePayload = createCachePayload()
const cachedPayload = forceRebuild ? null : readCachePayload()

if (!forceRebuild && currentCachePayload && payloadsMatch(cachedPayload, currentCachePayload)) {
  console.log(
    `[electron-native] ${getNativeModuleLabel()} already rebuilt for Electron ${electronVersion}`,
  )
  process.exit(0)
}

console.log(`[electron-native] rebuilding ${getNativeModuleLabel()} for Electron ${electronVersion}`)

const result = spawnSync(
  process.execPath,
  [
    rebuildCliPath,
    '--version',
    electronVersion,
    '--force',
    '--only',
    'better-sqlite3',
    '--types',
    'prod',
  ],
  { stdio: 'inherit' },
)

if (result.error) {
  throw result.error
}

const status = result.status ?? 1
if (status !== 0) {
  process.exit(status)
}

const rebuiltCachePayload = createCachePayload()
if (!rebuiltCachePayload) {
  throw new Error('Electron native rebuild completed, but the rebuilt binary was not found.')
}

writeCachePayload(rebuiltCachePayload)
console.log(`[electron-native] cached rebuild state for ${getNativeModuleLabel()}`)
