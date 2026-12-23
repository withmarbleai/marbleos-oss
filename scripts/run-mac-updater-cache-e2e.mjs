import { spawn, execFile } from 'node:child_process'
import { createServer } from 'node:http'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getAppUpdateFeedFileName } from '../electron/app-update-state.mjs'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const appRoot = path.resolve(__dirname, '..')

const versions = ['0.0.164', '0.0.165', '0.0.166']
const [installedVersion, firstUpdateVersion, secondUpdateVersion] = versions
const productName = 'MarbleOS Updater E2E'
const appId = 'ai.withmarble.marbleos.oss.updater-e2e'
const productionUpdaterCacheDirName = 'marbleos-oss-updater'
const feedFileName = getAppUpdateFeedFileName('darwin', process.arch)
const testRoot = path.join(appRoot, '.tmp', 'mac-updater-cache-e2e')
const serverRoot = path.join(testRoot, 'server')
const buildsRoot = path.join(testRoot, 'builds')
const installedAppRoot = path.join(testRoot, 'installed')
const userDataDir = path.join(testRoot, 'user-data')
const appStdoutPath = path.join(testRoot, 'app.stdout.log')
const appStderrPath = path.join(testRoot, 'app.stderr.log')
const packageJsonPath = path.join(appRoot, 'package.json')
const resourcesBinPath = path.join(appRoot, 'resources', 'bin')

let server = null
let appProcess = null
let originalPackageJson = null
let requireInstallVerification = false
let latestFeedFailureStatus = null
let latestFeedFailureRequestCount = 0

function log(message, data = null) {
  if (data) {
    console.log(`[mac-updater-e2e] ${message}`, data)
    return
  }

  console.log(`[mac-updater-e2e] ${message}`)
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    log(`running ${command} ${args.join(' ')}`)
    const child = spawn(command, args, {
      cwd: appRoot,
      env: {
        ...process.env,
        ...options.env,
      },
      stdio: options.stdio ?? 'inherit',
    })

    child.on('error', reject)
    child.on('exit', (code, signal) => {
      if (code === 0) {
        resolve()
        return
      }

      reject(
        new Error(
          `${command} ${args.join(' ')} failed with ${signal || `exit code ${code}`}`,
        ),
      )
    })
  })
}

function execFileText(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(command, args, options, (error, stdout, stderr) => {
      if (error) {
        error.stderr = stderr
        reject(error)
        return
      }

      resolve(String(stdout))
    })
  })
}

async function pathExists(filePath) {
  try {
    await fsp.access(filePath)
    return true
  } catch {
    return false
  }
}

async function removeIfExists(targetPath) {
  await fsp.rm(targetPath, { force: true, recursive: true }).catch(() => {})
}

async function getFileSize(filePath) {
  try {
    return (await fsp.stat(filePath)).size
  } catch {
    return 0
  }
}

async function appendAppLogMarker(label) {
  await fsp.mkdir(testRoot, { recursive: true })
  await fsp.appendFile(appStdoutPath, `\n[mac-updater-e2e] ${label}\n`, 'utf8')
  return getFileSize(appStdoutPath)
}

async function readAppStdoutSince(offset) {
  const contents = await fsp.readFile(appStdoutPath, 'utf8').catch(() => '')
  return contents.slice(offset)
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function buildStatusPublishedPattern(status, version = undefined) {
  const versionPattern =
    version === undefined
      ? ''
      : version === null
        ? "[\\s\\S]*?nextVersion: null"
        : `[\\s\\S]*?nextVersion: '${escapeRegExp(version)}'`

  return new RegExp(
    `status-published \\{[\\s\\S]*?nextStatus: '${escapeRegExp(status)}'${versionPattern}`,
  )
}

async function waitForStatusPublished(logOffset, status, version, label) {
  const pattern = buildStatusPublishedPattern(status, version)
  await waitFor(
    label,
    async () => {
      const section = await readAppStdoutSince(logOffset)
      return pattern.test(section) ? { matched: true } : null
    },
    90_000,
    500,
  )
}

async function assertStatusNotPublished(logOffset, status, version, label) {
  const section = await readAppStdoutSince(logOffset)
  const pattern = buildStatusPublishedPattern(status, version)
  if (pattern.test(section)) {
    throw new Error(`${label}: saw status ${status} for ${version} after relaunch.`)
  }
}

async function resolveMacSigningIdentity() {
  const explicitIdentity = process.env.MARBLEOS_E2E_MAC_SIGN_IDENTITY?.trim()
  if (explicitIdentity) {
    log('using mac signing identity from MARBLEOS_E2E_MAC_SIGN_IDENTITY')
    return explicitIdentity
  }

  if (!requireInstallVerification) {
    log('using ad-hoc signing for cache replacement test')
    return '-'
  }

  const identities = await execFileText('security', [
    'find-identity',
    '-v',
    '-p',
    'codesigning',
  ]).catch(() => '')
  const match = identities.match(/^\s*\d+\)\s+([a-fA-F0-9]{40})\s+"/m)
  if (match) {
    log('using first local mac code-signing identity for test builds', {
      identityHash: match[1],
    })
    return match[1]
  }

  log('no local mac code-signing identity found; falling back to ad-hoc signing')
  return '-'
}

async function findFirst(root, predicate) {
  const entries = await fsp.readdir(root, { withFileTypes: true })
  for (const entry of entries) {
    const entryPath = path.join(root, entry.name)
    if (predicate(entryPath, entry)) {
      return entryPath
    }
    if (entry.isDirectory()) {
      const nested = await findFirst(entryPath, predicate).catch(() => null)
      if (nested) {
        return nested
      }
    }
  }

  return null
}

async function waitFor(label, predicate, timeoutMs = 120_000, intervalMs = 1_000) {
  const startedAt = Date.now()
  let lastValue = null
  while (Date.now() - startedAt < timeoutMs) {
    lastValue = await predicate()
    if (lastValue) {
      log(`observed ${label}`)
      return lastValue
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }

  throw new Error(`Timed out waiting for ${label}. Last value: ${JSON.stringify(lastValue)}`)
}

function updatePackageVersion(version) {
  const packageJson = JSON.parse(originalPackageJson)
  packageJson.version = version
  fs.writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`)
}

function parseLatestMacYml(contents) {
  const version = contents.match(/^version:\s*['"]?([^'"\r\n#]+?)['"]?\s*$/m)?.[1]
  const sha512 = contents.match(/^\s*sha512:\s*['"]?([^'"\r\n#]+?)['"]?\s*$/m)?.[1]
  const url =
    contents.match(/^\s*(?:-\s*)?url:\s*['"]?([^'"\r\n#]+?)['"]?\s*$/m)?.[1] ||
    contents.match(/^path:\s*['"]?([^'"\r\n#]+?)['"]?\s*$/m)?.[1]

  if (!version || !sha512 || !url) {
    throw new Error('latest-mac.yml is missing version, sha512, or file url.')
  }

  return { version: version.trim(), sha512: sha512.trim(), url: url.trim() }
}

function parseSingleRangeHeader(rangeHeader, fileSize) {
  if (typeof rangeHeader !== 'string') {
    return null
  }

  const match = rangeHeader.match(/^bytes=(\d*)-(\d*)$/)
  if (!match) {
    return null
  }

  const startText = match[1]
  const endText = match[2]
  if (!startText && !endText) {
    return null
  }

  let start = startText ? Number.parseInt(startText, 10) : null
  let end = endText ? Number.parseInt(endText, 10) : null
  if (
    (start !== null && !Number.isFinite(start)) ||
    (end !== null && !Number.isFinite(end))
  ) {
    return null
  }

  if (start === null) {
    const suffixLength = Math.min(end, fileSize)
    start = fileSize - suffixLength
    end = fileSize - 1
  } else if (end === null || end >= fileSize) {
    end = fileSize - 1
  }

  if (start < 0 || end < start || start >= fileSize) {
    return null
  }

  return { start, end }
}

async function readLatestMetadata(latestPath) {
  const contents = await fsp.readFile(latestPath, 'utf8')
  return { ...parseLatestMacYml(contents), contents }
}

async function startStaticServer() {
  await fsp.mkdir(serverRoot, { recursive: true })
  server = createServer(async (request, response) => {
    try {
      const requestUrl = new URL(request.url || '/', 'http://127.0.0.1')
      const relativePath =
        requestUrl.pathname === '/'
          ? feedFileName
          : decodeURIComponent(requestUrl.pathname.slice(1))
      if (relativePath === feedFileName && latestFeedFailureStatus !== null) {
        latestFeedFailureRequestCount += 1
        response.writeHead(latestFeedFailureStatus, {
          'cache-control': 'no-store',
        })
        response.end('Latest metadata unavailable')
        return
      }
      const filePath = path.resolve(serverRoot, relativePath)
      if (!filePath.startsWith(`${path.resolve(serverRoot)}${path.sep}`)) {
        response.writeHead(403)
        response.end('Forbidden')
        return
      }
      const stat = await fsp.stat(filePath)
      const range = parseSingleRangeHeader(request.headers.range, stat.size)
      if (range) {
        response.writeHead(206, {
          'accept-ranges': 'bytes',
          'cache-control': 'no-store',
          'content-length': range.end - range.start + 1,
          'content-range': `bytes ${range.start}-${range.end}/${stat.size}`,
        })
        fs.createReadStream(filePath, range).pipe(response)
        return
      }

      response.writeHead(200, {
        'accept-ranges': 'bytes',
        'cache-control': 'no-store',
        'content-length': stat.size,
      })
      fs.createReadStream(filePath).pipe(response)
    } catch {
      response.writeHead(404)
      response.end('Not found')
    }
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })

  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('Unable to determine local update server port.')
  }

  return `http://127.0.0.1:${address.port}/`
}

async function buildVersion(version, updateUrl, macSigningIdentity) {
  updatePackageVersion(version)
  await run('npm', ['run', 'build'])

  const outputDir = path.join(buildsRoot, version)
  await removeIfExists(outputDir)
  await run('npx', [
    'electron-builder',
    '--mac',
    'zip',
    `--${process.arch}`,
    '--publish',
    'never',
    `-c.appId=${appId}`,
    `-c.productName=${productName}`,
    '-c.extraMetadata.name=marbleos-updater-e2e',
    `-c.extraMetadata.productName=${productName}`,
    `-c.directories.output=${outputDir}`,
    `-c.publish.url=${updateUrl}`,
    '-c.publish.useMultipleRangeRequest=false',
    '-c.forceCodeSigning=false',
    `-c.mac.identity=${macSigningIdentity}`,
    '-c.mac.hardenedRuntime=false',
    '-c.mac.gatekeeperAssess=false',
  ], {
    env: {
      CSC_IDENTITY_AUTO_DISCOVERY: 'false',
    },
  })

  const latestPath = path.join(outputDir, 'latest-mac.yml')
  const zipPath = await findFirst(
    outputDir,
    (entryPath, entry) => entry.isFile() && entryPath.endsWith('.zip'),
  )
  const appPath = await findFirst(
    outputDir,
    (entryPath, entry) => entry.isDirectory() && entryPath.endsWith('.app'),
  )

  if (!zipPath || !appPath || !(await pathExists(latestPath))) {
    throw new Error(`Build ${version} did not produce app, zip, and latest-mac.yml.`)
  }

  const blockmapPaths = []
  await collectFiles(outputDir, (entryPath) => entryPath.endsWith('.blockmap'), blockmapPaths)

  return {
    version,
    outputDir,
    appPath,
    zipPath,
    latestPath,
    blockmapPaths,
    metadata: await readLatestMetadata(latestPath),
  }
}

async function collectFiles(root, predicate, results) {
  const entries = await fsp.readdir(root, { withFileTypes: true })
  for (const entry of entries) {
    const entryPath = path.join(root, entry.name)
    if (entry.isDirectory()) {
      await collectFiles(entryPath, predicate, results)
    } else if (predicate(entryPath)) {
      results.push(entryPath)
    }
  }
}

async function stageUpdateAssets(build) {
  await fsp.copyFile(build.zipPath, path.join(serverRoot, path.basename(build.zipPath)))
  for (const blockmapPath of build.blockmapPaths) {
    await fsp.copyFile(blockmapPath, path.join(serverRoot, path.basename(blockmapPath)))
  }
}

async function publishLatest(build) {
  latestFeedFailureStatus = null
  await fsp.copyFile(build.latestPath, path.join(serverRoot, feedFileName))
  log(`local update server now offers ${build.version}`)
}

function failLatestFeed(status) {
  latestFeedFailureStatus = status
  log(`local update server now fails ${feedFileName} with HTTP ${status}`)
}

async function copyInstalledApp(appPath) {
  await removeIfExists(installedAppRoot)
  await fsp.mkdir(installedAppRoot, { recursive: true })
  const installedAppPath = path.join(installedAppRoot, `${productName}.app`)
  await run('ditto', [appPath, installedAppPath])
  return installedAppPath
}

async function readUpdaterCacheDirName(appPath) {
  const appUpdateYmlPath = path.join(appPath, 'Contents', 'Resources', 'app-update.yml')
  const contents = await fsp.readFile(appUpdateYmlPath, 'utf8')
  const match = contents.match(/^updaterCacheDirName:\s*['"]?([^'"\r\n#]+?)['"]?\s*$/m)
  if (!match) {
    throw new Error(`Unable to read updaterCacheDirName from ${appUpdateYmlPath}`)
  }

  return match[1].trim()
}

async function readAppVersion(appPath) {
  return (
    await execFileText('/usr/libexec/PlistBuddy', [
      '-c',
      'Print :CFBundleShortVersionString',
      path.join(appPath, 'Contents', 'Info.plist'),
    ])
  ).trim()
}

async function findAppExecutable(appPath) {
  const executableDir = path.join(appPath, 'Contents', 'MacOS')
  const entries = await fsp.readdir(executableDir, { withFileTypes: true })
  const executable = entries.find((entry) => entry.isFile())
  if (!executable) {
    throw new Error(`No app executable found in ${executableDir}`)
  }

  return path.join(executableDir, executable.name)
}

async function readCacheInfo(cacheDir) {
  const infoPath = path.join(cacheDir, 'pending', 'update-info.json')
  if (!(await pathExists(infoPath))) {
    return null
  }

  const info = JSON.parse(await fsp.readFile(infoPath, 'utf8'))
  const updatePath =
    typeof info.fileName === 'string'
      ? path.join(cacheDir, 'pending', info.fileName)
      : null
  return {
    ...info,
    updatePath,
    updateExists: updatePath ? await pathExists(updatePath) : false,
  }
}

async function assertCachedUpdate(cacheDir, build, label) {
  await waitFor(
    label,
    async () => {
      const info = await readCacheInfo(cacheDir)
      return info?.sha512 === build.metadata.sha512 && info.updateExists
        ? info
        : null
    },
    180_000,
  )
}

async function assertCacheCleared(cacheDir, staleBuild, label) {
  await waitFor(
    label,
    async () => {
      const info = await readCacheInfo(cacheDir)
      const cleared =
        !info ||
        info.sha512 !== staleBuild.metadata.sha512 ||
        !info.updateExists
      return cleared ? { cleared: true, info } : null
    },
    60_000,
  )
}

async function assertLatestFeedFailureObserved(previousFailureCount) {
  await waitFor(
    `failed ${feedFileName} request`,
    async () =>
      latestFeedFailureRequestCount > previousFailureCount
        ? { latestFeedFailureRequestCount }
        : null,
    60_000,
  )
}

async function launchApp(appPath, cacheDir, options = {}) {
  const {
    resetState = false,
    label = `launch ${path.basename(appPath)}`,
    autoInstallVersion = null,
  } = options

  if (resetState) {
    await removeIfExists(userDataDir)
    await removeIfExists(cacheDir)
    await removeIfExists(path.join(os.homedir(), 'Library', 'Caches', `${appId}.ShipIt`))
    await removeIfExists(appStdoutPath)
    await removeIfExists(appStderrPath)
  }
  await fsp.mkdir(userDataDir, { recursive: true })

  const executablePath = await findAppExecutable(appPath)
  const logOffset = await appendAppLogMarker(label)
  const stdout = fs.openSync(appStdoutPath, 'a')
  const stderr = fs.openSync(appStderrPath, 'a')
  const appEnv = {
    ...process.env,
    MARBLEOS_USER_DATA_DIR: userDataDir,
    MARBLEOS_UPDATE_CHECK_INTERVAL_MS: '5000',
    MARBLEOS_E2E_UPDATER_HARNESS: '1',
  }
  if (autoInstallVersion) {
    appEnv.MARBLEOS_E2E_AUTO_INSTALL_UPDATE_VERSION = autoInstallVersion
  }

  appProcess = spawn(executablePath, [], {
    cwd: path.dirname(executablePath),
    env: appEnv,
    stdio: ['ignore', stdout, stderr],
  })
  appProcess.on('exit', (code, signal) => {
    log(`app process exited with ${signal || code}`)
  })

  return { process: appProcess, logOffset }
}

async function stopAppProcess(reason = 'stop app') {
  if (appProcess && appProcess.exitCode === null) {
    log(reason)
    const processToStop = appProcess
    await new Promise((resolve) => {
      const timeout = setTimeout(resolve, 5_000)
      processToStop.once('exit', () => {
        clearTimeout(timeout)
        resolve()
      })
      processToStop.kill('SIGTERM')
    })
  }
  appProcess = null
}

async function cleanupAppProcess() {
  await stopAppProcess('cleanup app process')
  await execFileText('pkill', ['-f', productName]).catch(() => '')
}

async function restoreTrackedFiles() {
  if (originalPackageJson !== null) {
    fs.writeFileSync(packageJsonPath, originalPackageJson)
  }
}

async function main() {
  if (process.platform !== 'darwin') {
    throw new Error('This harness currently runs on macOS only.')
  }
  if (!['arm64', 'x64'].includes(process.arch)) {
    throw new Error(`Unsupported macOS arch for electron-builder: ${process.arch}`)
  }
  requireInstallVerification = process.env.MARBLEOS_E2E_REQUIRE_INSTALL === '1'

  originalPackageJson = await fsp.readFile(packageJsonPath, 'utf8')

  await removeIfExists(testRoot)
  await fsp.mkdir(testRoot, { recursive: true })
  await fsp.mkdir(resourcesBinPath, { recursive: true })

  const updateUrl = await startStaticServer()
  log(`local update server listening at ${updateUrl}`)
  const macSigningIdentity = await resolveMacSigningIdentity()

  await run('npm', ['run', 'rebuild:electron-native'])

  const installedBuild = await buildVersion(installedVersion, updateUrl, macSigningIdentity)
  const firstUpdateBuild = await buildVersion(firstUpdateVersion, updateUrl, macSigningIdentity)
  const secondUpdateBuild = await buildVersion(secondUpdateVersion, updateUrl, macSigningIdentity)

  await stageUpdateAssets(firstUpdateBuild)
  await stageUpdateAssets(secondUpdateBuild)
  await publishLatest(firstUpdateBuild)

  let installedAppPath = await copyInstalledApp(installedBuild.appPath)
  const installedAppVersion = await readAppVersion(installedAppPath)
  if (installedAppVersion !== installedVersion) {
    throw new Error(`Installed app version ${installedAppVersion} did not equal ${installedVersion}`)
  }

  const updaterCacheDirName = await readUpdaterCacheDirName(installedAppPath)
  if (updaterCacheDirName === productionUpdaterCacheDirName) {
    throw new Error(
      `Refusing to run against production updater cache ${productionUpdaterCacheDirName}.`,
    )
  }
  const updaterCacheDir = path.join(os.homedir(), 'Library', 'Caches', updaterCacheDirName)
  log('using updater cache', { updaterCacheDir })
  await launchApp(installedAppPath, updaterCacheDir, {
    resetState: true,
    label: `initial launch ${installedVersion}`,
  })

  await assertCachedUpdate(
    updaterCacheDir,
    firstUpdateBuild,
    `cached update ${firstUpdateVersion}`,
  )

  await stopAppProcess(
    `restart before replacing cached ${firstUpdateVersion} with ${secondUpdateVersion}`,
  )
  await publishLatest(secondUpdateBuild)
  const restartReplacementLaunch = await launchApp(installedAppPath, updaterCacheDir, {
    label: `relaunch ${installedVersion} with cached ${firstUpdateVersion} and server ${secondUpdateVersion}`,
  })
  await waitForStatusPublished(
    restartReplacementLaunch.logOffset,
    'checking',
    undefined,
    `checking status after relaunch with cached ${firstUpdateVersion}`,
  )

  await assertCachedUpdate(
    updaterCacheDir,
    secondUpdateBuild,
    `cached update ${secondUpdateVersion} after relaunch`,
  )
  await waitForStatusPublished(
    restartReplacementLaunch.logOffset,
    'downloaded',
    secondUpdateVersion,
    `downloaded status ${secondUpdateVersion} after relaunch`,
  )
  await assertStatusNotPublished(
    restartReplacementLaunch.logOffset,
    'downloaded',
    firstUpdateVersion,
    `old downloaded status ${firstUpdateVersion} after relaunch`,
  )

  await publishLatest(firstUpdateBuild)
  await assertCachedUpdate(
    updaterCacheDir,
    firstUpdateBuild,
    `cached update ${firstUpdateVersion} before same-version relaunch`,
  )

  await stopAppProcess(`simulate app restart after updating to ${firstUpdateVersion}`)
  installedAppPath = await copyInstalledApp(firstUpdateBuild.appPath)
  const updatedInstalledAppVersion = await readAppVersion(installedAppPath)
  if (updatedInstalledAppVersion !== firstUpdateVersion) {
    throw new Error(
      `Updated installed app version ${updatedInstalledAppVersion} did not equal ${firstUpdateVersion}`,
    )
  }
  await publishLatest(firstUpdateBuild)
  const sameVersionLaunch = await launchApp(installedAppPath, updaterCacheDir, {
    label: `relaunch ${firstUpdateVersion} with cached ${firstUpdateVersion}`,
  })
  await waitForStatusPublished(
    sameVersionLaunch.logOffset,
    'checking',
    undefined,
    `checking status after relaunch into ${firstUpdateVersion}`,
  )
  await assertStatusNotPublished(
    sameVersionLaunch.logOffset,
    'downloaded',
    firstUpdateVersion,
    `same-version downloaded status ${firstUpdateVersion} after relaunch`,
  )
  await assertCacheCleared(
    updaterCacheDir,
    firstUpdateBuild,
    `cleared cached update after relaunch into ${firstUpdateVersion}`,
  )

  await publishLatest(secondUpdateBuild)
  await assertCachedUpdate(
    updaterCacheDir,
    secondUpdateBuild,
    `cached update ${secondUpdateVersion} after same-version relaunch clear`,
  )
  await assertStatusNotPublished(
    sameVersionLaunch.logOffset,
    'downloaded',
    firstUpdateVersion,
    `same-version downloaded status ${firstUpdateVersion} after next update download`,
  )

  const previousFailureCount = latestFeedFailureRequestCount
  failLatestFeed(503)
  await assertLatestFeedFailureObserved(previousFailureCount)
  const cacheInfoAfterFeedFailure = await readCacheInfo(updaterCacheDir)
  if (
    cacheInfoAfterFeedFailure?.sha512 !== secondUpdateBuild.metadata.sha512 ||
    !cacheInfoAfterFeedFailure.updateExists
  ) {
    throw new Error('Feed request failure did not preserve the cached update.')
  }

  let installVerified = false
  if (requireInstallVerification) {
    await stopAppProcess(`start install verification for ${secondUpdateVersion}`)
    await launchApp(installedAppPath, updaterCacheDir, {
      label: `install verification ${secondUpdateVersion}`,
      autoInstallVersion: secondUpdateVersion,
    })
    await waitFor(
      `installed app version ${secondUpdateVersion}`,
      async () => {
        const version = await readAppVersion(installedAppPath).catch(() => null)
        return version === secondUpdateVersion ? { version } : null
      },
      180_000,
    )
    installVerified = true
  } else {
    log('skipping install verification; set MARBLEOS_E2E_REQUIRE_INSTALL=1 to require it')
  }

  const result = {
    installedVersion,
    firstUpdateVersion,
    secondUpdateVersion,
    updateUrl,
    userDataDir,
    updaterCacheDir,
    installedAppPath,
    appStdoutPath,
    appStderrPath,
    macSigningIdentity,
    installVerified,
    requireInstallVerification,
    restartReplacementVerified: true,
    restartOldPromptSuppressed: true,
    sameVersionRelaunchClearVerified: true,
    feedFailurePreservedCache: true,
  }
  await fsp.writeFile(
    path.join(testRoot, 'result.json'),
    `${JSON.stringify(result, null, 2)}\n`,
  )
  log('PASS', result)
}

try {
  await main()
} finally {
  await cleanupAppProcess().catch(() => {})
  if (server) {
    await new Promise((resolve) => server.close(resolve)).catch(() => {})
  }
  await restoreTrackedFiles().catch((error) => {
    console.warn(`[mac-updater-e2e] failed to restore tracked files: ${error.message}`)
  })
}
