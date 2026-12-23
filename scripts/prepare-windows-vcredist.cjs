const fs = require('node:fs')
const fsp = require('node:fs/promises')
const https = require('node:https')
const { createHash } = require('node:crypto')
const { spawnSync } = require('node:child_process')
const path = require('node:path')
const { Arch } = require('builder-util')
const {
  WINDOWS_VC_REDIST_SHA256,
  WINDOWS_VC_REDIST_URL,
  WINDOWS_VC_REDIST_VERSION,
} = require('../shared/runtime-versions.cjs')

function httpsGet(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        httpsGet(res.headers.location).then(resolve, reject)
        res.resume()
        return
      }

      if (res.statusCode !== 200) {
        res.resume()
        reject(new Error(`Download failed with status ${res.statusCode}`))
        return
      }

      resolve(res)
    }).on('error', reject)
  })
}

async function downloadFile(url, destPath) {
  const response = await httpsGet(url)

  await new Promise((resolve, reject) => {
    const stream = fs.createWriteStream(destPath)
    response.pipe(stream)
    stream.on('finish', () => {
      stream.close()
      resolve()
    })
    stream.on('error', reject)
    response.on('error', reject)
  })
}

async function computeFileSha256(filePath) {
  const hash = createHash('sha256')
  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(filePath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', resolve)
  })
  return hash.digest('hex')
}

function buildCodexClaudeProxy(context) {
  const goos = process.platform === 'win32' ? 'windows' : 'darwin'
  const goarch = process.arch === 'x64' ? 'amd64' : process.arch
  const projectDir = context.packager.projectDir
  const scriptPath = path.join(projectDir, 'scripts', 'build-codex-claude-proxy.mjs')
  const result = spawnSync(
    process.execPath,
    [scriptPath, '--goos', goos, '--goarch', goarch, '--if-needed'],
    {
      cwd: projectDir,
      stdio: 'inherit',
      env: process.env,
    },
  )

  if (result.error) {
    throw result.error
  }

  if ((result.status ?? 1) !== 0) {
    throw new Error(
      `Failed to build Claude proxy for ${goos}/${goarch} (exit ${result.status ?? 1}).`,
    )
  }
}

async function prepareWindowsVcRedist(context) {
  if (context.electronPlatformName !== 'win32') {
    return
  }

  const outputDir = path.join(context.packager.projectDir, 'build', 'windows')
  const outputPath = path.join(outputDir, 'vc_redist.x64.exe')
  const tempOutputPath = `${outputPath}.download`

  try {
    const stats = await fsp.stat(outputPath)
    if (stats.isFile() && stats.size > 0) {
      const existingSha256 = await computeFileSha256(outputPath)
      if (existingSha256 === WINDOWS_VC_REDIST_SHA256) {
        return
      }
    }
  } catch {
    // Download a fresh copy below.
  }

  await fsp.mkdir(outputDir, { recursive: true })
  await fsp.rm(tempOutputPath, { force: true })
  try {
    await downloadFile(WINDOWS_VC_REDIST_URL, tempOutputPath)
    const downloadedSha256 = await computeFileSha256(tempOutputPath)
    if (downloadedSha256 !== WINDOWS_VC_REDIST_SHA256) {
      throw new Error(
        `Visual C++ Redistributable ${WINDOWS_VC_REDIST_VERSION} checksum mismatch. ` +
          `Expected ${WINDOWS_VC_REDIST_SHA256}, got ${downloadedSha256}.`,
      )
    }
    await fsp.rename(tempOutputPath, outputPath)
  } catch (error) {
    await fsp.rm(tempOutputPath, { force: true })
    throw error
  }
}

exports.default = async function beforePack(context) {
  if (context.electronPlatformName !== process.platform || Arch[context.arch] !== process.arch) {
    throw new Error('Build on the target OS and CPU to bundle the correct desktop runtime.')
  }
  await import('./ensure-dev-codex-runtime.mjs')
  buildCodexClaudeProxy(context)
  await prepareWindowsVcRedist(context)
}
