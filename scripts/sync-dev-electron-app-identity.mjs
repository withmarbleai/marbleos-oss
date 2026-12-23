import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveDevelopmentAppIdentity } from '../shared/app-identity.js'

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..')
const PACKAGE_JSON_PATH = path.join(REPO_ROOT, 'package.json')
const SOURCE_ICON_PATH = path.join(REPO_ROOT, 'resources', 'icon.icns')
const ELECTRON_APP_PATH = path.join(
  REPO_ROOT,
  'node_modules',
  'electron',
  'dist',
  'Electron.app',
)
const ELECTRON_INFO_PLIST_PATH = path.join(ELECTRON_APP_PATH, 'Contents', 'Info.plist')
const ELECTRON_ICON_FILE_NAME = 'marbleos.icns'
const ELECTRON_ICON_PATH = path.join(
  ELECTRON_APP_PATH,
  'Contents',
  'Resources',
  ELECTRON_ICON_FILE_NAME,
)
const CACHE_PATH = path.join(
  REPO_ROOT,
  'node_modules',
  '.cache',
  'marbleos',
  'dev-electron-app-identity.json',
)

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function escapePlistString(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function setPlistString(plist, key, value) {
  const pattern = new RegExp(
    `(<key>${escapeRegExp(key)}</key>\\s*<string>)([^<]*)(</string>)`,
  )
  if (!pattern.test(plist)) {
    throw new Error(`Electron Info.plist is missing ${key}.`)
  }

  return plist.replace(pattern, `$1${escapePlistString(value)}$3`)
}

async function readJson(pathname) {
  return JSON.parse(await fsp.readFile(pathname, 'utf8'))
}

async function readJsonIfExists(pathname) {
  try {
    return await readJson(pathname)
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return null
    }
    throw error
  }
}

async function sha256File(pathname) {
  const hash = crypto.createHash('sha256')
  const stream = fs.createReadStream(pathname)
  for await (const chunk of stream) {
    hash.update(chunk)
  }
  return hash.digest('hex')
}

async function writeJsonAtomic(pathname, value) {
  await fsp.mkdir(path.dirname(pathname), { recursive: true })
  const tempPath = `${pathname}.${process.pid}.tmp`
  await fsp.writeFile(tempPath, `${JSON.stringify(value, null, 2)}\n`)
  await fsp.rename(tempPath, pathname)
}

async function main() {
  if (process.platform !== 'darwin') {
    console.log('[dev-electron-identity] skipped on non-macOS platform')
    return
  }

  const packageJson = await readJson(PACKAGE_JSON_PATH)
  const developmentIdentity = resolveDevelopmentAppIdentity({
    appId: packageJson.build?.appId,
    productName: packageJson.productName,
  })
  const appName = developmentIdentity.productName
  const bundleIdentifier = developmentIdentity.appId
  const sourceIconHash = await sha256File(SOURCE_ICON_PATH)
  const desired = {
    appName,
    bundleIdentifier,
    iconFileName: ELECTRON_ICON_FILE_NAME,
    sourceIconHash,
    targetIconPath: ELECTRON_ICON_PATH,
    targetInfoPlistPath: ELECTRON_INFO_PLIST_PATH,
  }
  const cache = await readJsonIfExists(CACHE_PATH)
  const currentTargetIconHash = fs.existsSync(ELECTRON_ICON_PATH)
    ? await sha256File(ELECTRON_ICON_PATH)
    : null
  const currentPlist = await fsp.readFile(ELECTRON_INFO_PLIST_PATH, 'utf8')
  let nextPlist = currentPlist
  nextPlist = setPlistString(nextPlist, 'CFBundleName', appName)
  nextPlist = setPlistString(nextPlist, 'CFBundleDisplayName', appName)
  nextPlist = setPlistString(nextPlist, 'CFBundleIdentifier', bundleIdentifier)
  nextPlist = setPlistString(nextPlist, 'CFBundleIconFile', ELECTRON_ICON_FILE_NAME)
  const hasDesiredPlistIdentity = currentPlist === nextPlist

  if (
    cache &&
    JSON.stringify(cache.desired) === JSON.stringify(desired) &&
    currentTargetIconHash === sourceIconHash &&
    hasDesiredPlistIdentity
  ) {
    console.log(`[dev-electron-identity] Electron.app already identifies as ${appName}`)
    return
  }

  await fsp.copyFile(SOURCE_ICON_PATH, ELECTRON_ICON_PATH)

  await fsp.writeFile(ELECTRON_INFO_PLIST_PATH, nextPlist)

  const now = new Date()
  await fsp.utimes(ELECTRON_APP_PATH, now, now)
  await writeJsonAtomic(CACHE_PATH, {
    desired,
    syncedAt: now.toISOString(),
  })

  console.log(
    `[dev-electron-identity] updated Electron.app identity to ${appName}`,
  )
}

main().catch((error) => {
  console.error('[dev-electron-identity] failed:', error)
  process.exitCode = 1
})
