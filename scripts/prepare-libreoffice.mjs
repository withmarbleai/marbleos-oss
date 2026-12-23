import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync } from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import builderUtil from 'builder-util'
import {
  LIBREOFFICE_VERSION,
  libreOfficeDevDirectory,
  libreOfficeExecutable,
} from '../electron/libreoffice.mjs'

// SHA-256 values published beside each official installer (append .sha256).
const installers = {
  'darwin-arm64': {
    file: `mac/aarch64/LibreOffice_${LIBREOFFICE_VERSION}_MacOS_aarch64.dmg`,
    sha256: 'f12ba7fd6704a3c18b0db57aeccdb6b2e7f5dd324226450866ac2c5ceaf0c5ae',
  },
  'darwin-x64': {
    file: `mac/x86_64/LibreOffice_${LIBREOFFICE_VERSION}_MacOS_x86-64.dmg`,
    sha256: 'c0600e14f6bc3187b4edeacb770ddbfd6d63ed9f5b8ce27581e9b02e139ce946',
  },
  'win32-x64': {
    file: `win/x86_64/LibreOffice_${LIBREOFFICE_VERSION}_Win_x86-64.msi`,
    sha256: 'ee44cbdb322e78eb730ccc4f6a3363443f71918b8ac7970dd3297a44da4588db',
  },
}

async function getInstaller({ file, sha256 }, temp) {
  const installer = path.join(path.dirname(temp), path.basename(file))
  const cached = existsSync(installer)
  const source = cached ? installer : path.join(temp, path.basename(file))
  if (!cached) {
    const url = `https://download.documentfoundation.org/libreoffice/stable/${LIBREOFFICE_VERSION}/${file}`
    console.log(`Downloading ${url}`)
    const response = await fetch(url)
    if (!response.ok) throw new Error(`LibreOffice download failed: HTTP ${response.status}`)
    await pipeline(response.body, createWriteStream(source))
  }
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(source)) hash.update(chunk)
  if (hash.digest('hex') !== sha256) {
    throw new Error(`LibreOffice checksum mismatch: ${source}`)
  }
  if (!cached) await fsp.rename(source, installer)
  return installer
}

function extractMacApp(installer, directory, temp) {
  const mount = path.join(temp, 'mount')
  execFileSync('hdiutil', ['attach', '-readonly', '-nobrowse', '-mountpoint', mount, installer])
  try {
    execFileSync('ditto', [path.join(mount, 'LibreOffice.app'), path.join(directory, 'LibreOffice.app')])
  } finally {
    execFileSync('hdiutil', ['detach', mount])
  }
}

async function prepareLibreOffice(platform, arch, destination) {
  const installerInfo = installers[`${platform}-${arch}`]
  if (!installerInfo || platform !== process.platform) {
    throw new Error(`Cannot prepare LibreOffice for ${platform}-${arch} on ${process.platform}.`)
  }
  const cache = path.dirname(libreOfficeDevDirectory(platform, arch))
  await fsp.mkdir(cache, { recursive: true })
  const temp = await fsp.mkdtemp(path.join(cache, 'prepare-office-'))
  try {
    const installer = await getInstaller(installerInfo, temp)
    const directory = path.join(temp, 'libreoffice')
    await fsp.mkdir(directory)
    if (platform === 'darwin') {
      extractMacApp(installer, directory, temp)
    } else {
      // Administrative extraction leaves system installations untouched.
      execFileSync('msiexec.exe', ['/a', installer, '/qn', '/norestart', `TARGETDIR=${directory}`])
      await fsp.rm(path.join(directory, path.basename(installer)), { force: true })
    }
    await fsp.access(libreOfficeExecutable(directory, platform), fsp.constants.X_OK)
    // Keep the entire distribution, including its license and third-party notices.
    await fsp.writeFile(path.join(directory, 'SOURCE.txt'), [
      `LibreOffice ${LIBREOFFICE_VERSION} from The Document Foundation`,
      'https://www.libreoffice.org/about-us/licenses/',
      `Source code: https://download.documentfoundation.org/libreoffice/src/${LIBREOFFICE_VERSION}/`,
      '',
    ].join('\n'))
    await fsp.rename(directory, destination)
  } finally {
    await fsp.rm(temp, { recursive: true, force: true })
  }
}

// electron-builder runs this before signing. Ship only the target architecture.
export default async function afterPack(context) {
  const resources = context.packager.getResourcesDir(context.appOutDir)
  await prepareLibreOffice(
    context.electronPlatformName,
    builderUtil.Arch[context.arch],
    path.join(resources, 'libreoffice'),
  )
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const directory = libreOfficeDevDirectory(process.platform, process.arch)
  if (!existsSync(libreOfficeExecutable(directory, process.platform))) {
    await prepareLibreOffice(process.platform, process.arch, directory)
  }
}
