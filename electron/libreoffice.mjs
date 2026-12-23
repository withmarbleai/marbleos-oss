import { execFile, spawn } from 'node:child_process'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const LIBREOFFICE_VERSION = '26.8.4'
const CONVERSION_TIMEOUT_MS = 60_000

export function libreOfficeDevDirectory(platform, arch) {
  return path.resolve(
    import.meta.dirname, '..', '.tmp',
    `libreoffice-${LIBREOFFICE_VERSION}-${platform}-${arch}`,
  )
}

export function libreOfficeExecutable(directory, platform) {
  if (platform === 'darwin') {
    return path.join(directory, 'LibreOffice.app', 'Contents', 'MacOS', 'soffice')
  }
  if (platform === 'win32') return path.join(directory, 'program', 'soffice.com')
  throw new Error(`Unsupported LibreOffice platform: ${platform}`)
}

function runLibreOffice(args, cwd) {
  const directory = process.resourcesPath && !process.defaultApp
    ? path.join(process.resourcesPath, 'libreoffice')
    : libreOfficeDevDirectory(process.platform, process.arch)
  const executable = libreOfficeExecutable(directory, process.platform)
  const windows = process.platform === 'win32'
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, {
      cwd,
      stdio: 'ignore',
      detached: !windows,
      windowsHide: true,
    })
    // On Windows the console launcher starts soffice.bin as a child.
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      if (windows) {
        execFile(
          'taskkill.exe',
          ['/PID', String(child.pid), '/T', '/F'],
          { windowsHide: true },
          (error) => { if (error) reject(error) },
        )
      } else {
        try {
          process.kill(-child.pid, 'SIGKILL')
        } catch (error) {
          if (error.code !== 'ESRCH') reject(error)
        }
      }
    }, CONVERSION_TIMEOUT_MS)
    child.once('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.once('close', (code, signal) => {
      clearTimeout(timer)
      if (timedOut) reject(new Error('LibreOffice conversion timed out.'))
      else if (code === 0) resolve()
      else reject(new Error(`LibreOffice exited with ${signal ?? code}.`))
    })
  })
}

// Conversions use a private profile, independent of any running desktop session.
const PROFILE_SETTINGS = `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry">
  <item oor:path="/org.openoffice.Office.Common/Security/Scripting">
    <prop oor:name="DisableMacrosExecution" oor:op="fuse"><value>true</value></prop>
    <prop oor:name="BlockUntrustedRefererLinks" oor:op="fuse"><value>true</value></prop>
  </item>
</oor:items>`

export async function renderOfficePdf(sourceBuffer, fileName, run = runLibreOffice) {
  const directory = await fsp.mkdtemp(path.join(os.tmpdir(), 'marble-office-'))
  try {
    const profile = path.join(directory, 'profile')
    const user = path.join(profile, 'user')
    await fsp.mkdir(user, { recursive: true })
    const input = path.join(directory, `document${path.extname(fileName)}`)
    await fsp.writeFile(input, sourceBuffer)
    await fsp.writeFile(path.join(user, 'registrymodifications.xcu'), PROFILE_SETTINGS)
    await run([
      `-env:UserInstallation=${pathToFileURL(profile).href}`,
      '--headless', '--norestore', '--convert-to', 'pdf', '--outdir', directory, input,
    ], directory)
    // LibreOffice can exit successfully even when the import filter failed.
    const pdf = await fsp.readFile(path.join(directory, 'document.pdf'))
    if (!pdf.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
      throw new Error('LibreOffice did not create a PDF.')
    }
    return pdf
  } finally {
    await fsp.rm(directory, { recursive: true, force: true, maxRetries: 3 })
  }
}
