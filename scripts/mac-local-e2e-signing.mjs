import { signAsync } from '@electron/osx-sign'
import crypto from 'node:crypto'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..')
const PACKAGE_JSON_PATH = path.join(REPO_ROOT, 'package.json')
const SECURITY_PATH = '/usr/bin/security'
const OPENSSL_PATH = '/usr/bin/openssl'

export const LOCAL_MAC_SIGNING_IDENTITY_NAME =
  'MarbleOS Local E2E Signing'
export const LOCAL_MAC_SIGNING_KEYCHAIN_PATH = path.join(
  os.homedir(),
  'Library',
  'Keychains',
  'marbleos-local-e2e-signing.keychain-db',
)

const LOCAL_SIGNING_STATE_DIR = path.join(
  os.homedir(),
  'Library',
  'Application Support',
  'MarbleOS Local E2E Signing',
)
const KEYCHAIN_PASSWORD_PATH = path.join(
  LOCAL_SIGNING_STATE_DIR,
  'keychain-password',
)
const KEYCHAIN_UNLOCK_SECONDS = 21_600
const SECURITY_ITEM_NOT_FOUND_MESSAGE =
  'The specified item could not be found in the keychain.'

function requireMacOS() {
  if (process.platform !== 'darwin') {
    throw new Error('Local MarbleOS E2E signing is available only on macOS.')
  }
}

async function pathExists(pathname) {
  try {
    await fsp.access(pathname)
    return true
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return false
    }
    throw error
  }
}

async function run(command, args) {
  return execFileAsync(command, args, { maxBuffer: 10 * 1024 * 1024 })
}

async function runWithPrivateArgument(command, args, failureMessage) {
  try {
    return await run(command, args)
  } catch (error) {
    const detail = typeof error?.stderr === 'string' ? error.stderr.trim() : ''
    throw new Error(detail ? `${failureMessage}: ${detail}` : failureMessage)
  }
}

function isSecurityItemNotFound(error) {
  return (
    typeof error?.stderr === 'string' &&
    error.stderr.includes(SECURITY_ITEM_NOT_FOUND_MESSAGE)
  )
}

async function readOrCreateKeychainPassword() {
  if (await pathExists(KEYCHAIN_PASSWORD_PATH)) {
    const password = (await fsp.readFile(KEYCHAIN_PASSWORD_PATH, 'utf8')).trim()
    if (!password) {
      throw new Error(
        `Local signing keychain password file is empty: ${KEYCHAIN_PASSWORD_PATH}`,
      )
    }
    return password
  }

  if (await pathExists(LOCAL_MAC_SIGNING_KEYCHAIN_PATH)) {
    throw new Error(
      `Local signing keychain exists but its password file is missing: ${KEYCHAIN_PASSWORD_PATH}`,
    )
  }

  await fsp.mkdir(LOCAL_SIGNING_STATE_DIR, {
    recursive: true,
    mode: 0o700,
  })
  const password = crypto.randomBytes(32).toString('base64url')
  await fsp.writeFile(KEYCHAIN_PASSWORD_PATH, `${password}\n`, {
    flag: 'wx',
    mode: 0o600,
  })
  return password
}

async function unlockOrCreateKeychain(password) {
  if (!(await pathExists(LOCAL_MAC_SIGNING_KEYCHAIN_PATH))) {
    await runWithPrivateArgument(
      SECURITY_PATH,
      [
        'create-keychain',
        '-p',
        password,
        LOCAL_MAC_SIGNING_KEYCHAIN_PATH,
      ],
      'Could not create the local E2E signing keychain',
    )
    console.log(
      `[mac-local-signing] Created keychain ${LOCAL_MAC_SIGNING_KEYCHAIN_PATH}`,
    )
  }

  await runWithPrivateArgument(
    SECURITY_PATH,
    [
      'unlock-keychain',
      '-p',
      password,
      LOCAL_MAC_SIGNING_KEYCHAIN_PATH,
    ],
    'Could not unlock the local E2E signing keychain',
  )
  await run(SECURITY_PATH, [
    'set-keychain-settings',
    '-l',
    '-u',
    '-t',
    String(KEYCHAIN_UNLOCK_SECONDS),
    LOCAL_MAC_SIGNING_KEYCHAIN_PATH,
  ])
}

function parseUserKeychainSearchList(output) {
  return output
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line)
      } catch {
        throw new Error(`Could not parse keychain search-list entry: ${line}`)
      }
    })
}

async function readUserKeychainSearchList() {
  const { stdout } = await run(SECURITY_PATH, [
    'list-keychains',
    '-d',
    'user',
  ])
  return parseUserKeychainSearchList(stdout)
}

async function setUserKeychainSearchList(keychainPaths) {
  await run(SECURITY_PATH, [
    'list-keychains',
    '-d',
    'user',
    '-s',
    ...keychainPaths,
  ])
}

async function addLocalSigningKeychainToSearchList() {
  const keychainPaths = await readUserKeychainSearchList()
  if (keychainPaths.includes(LOCAL_MAC_SIGNING_KEYCHAIN_PATH)) {
    return
  }
  await setUserKeychainSearchList([
    ...keychainPaths,
    LOCAL_MAC_SIGNING_KEYCHAIN_PATH,
  ])
  console.log(
    `[mac-local-signing] Added ${LOCAL_MAC_SIGNING_KEYCHAIN_PATH} to the user keychain search list`,
  )
}

async function removeLocalSigningKeychainFromSearchList() {
  const keychainPaths = await readUserKeychainSearchList()
  const retainedPaths = keychainPaths.filter(
    (keychainPath) => keychainPath !== LOCAL_MAC_SIGNING_KEYCHAIN_PATH,
  )
  if (retainedPaths.length === keychainPaths.length) {
    return false
  }
  await setUserKeychainSearchList(retainedPaths)
  return true
}

function parseIdentity(output) {
  for (const line of output.split('\n')) {
    const match = line.match(/^\s*\d+\)\s+([a-fA-F0-9]+)\s+"([^"]+)"/)
    if (match?.[2] === LOCAL_MAC_SIGNING_IDENTITY_NAME) {
      return { hash: match[1], name: match[2] }
    }
  }
  return null
}

async function findLocalSigningIdentity({ validOnly = false } = {}) {
  const args = [
    'find-identity',
    '-p',
    'codesigning',
    LOCAL_MAC_SIGNING_KEYCHAIN_PATH,
  ]
  if (validOnly) {
    args.splice(1, 0, '-v')
  }
  const { stdout } = await run(SECURITY_PATH, args)
  return parseIdentity(stdout)
}

function buildOpenSSLConfig() {
  return [
    '[req]',
    'prompt = no',
    'distinguished_name = subject',
    'x509_extensions = code_signing',
    '',
    '[subject]',
    `commonName = ${LOCAL_MAC_SIGNING_IDENTITY_NAME}`,
    'organizationName = Marble',
    'organizationalUnitName = Local Development',
    '',
    '[code_signing]',
    'basicConstraints = critical,CA:false',
    'keyUsage = critical,digitalSignature',
    'extendedKeyUsage = critical,codeSigning',
    'subjectKeyIdentifier = hash',
    '',
  ].join('\n')
}

async function createLocalSigningIdentity(keychainPassword) {
  const tempDirectory = await fsp.mkdtemp(
    path.join(os.tmpdir(), 'marbleos-local-signing-'),
  )
  const configPath = path.join(tempDirectory, 'openssl.cnf')
  const privateKeyPath = path.join(tempDirectory, 'private-key.pem')
  const certificatePath = path.join(tempDirectory, 'certificate.pem')
  const pkcs12Path = path.join(tempDirectory, 'identity.p12')
  const importPassword = crypto.randomBytes(32).toString('base64url')

  try {
    await fsp.writeFile(configPath, buildOpenSSLConfig(), { mode: 0o600 })
    await run(OPENSSL_PATH, [
      'req',
      '-new',
      '-newkey',
      'rsa:2048',
      '-x509',
      '-sha256',
      '-days',
      '3650',
      '-nodes',
      '-config',
      configPath,
      '-keyout',
      privateKeyPath,
      '-out',
      certificatePath,
    ])
    await runWithPrivateArgument(
      OPENSSL_PATH,
      [
        'pkcs12',
        '-export',
        '-inkey',
        privateKeyPath,
        '-in',
        certificatePath,
        '-name',
        LOCAL_MAC_SIGNING_IDENTITY_NAME,
        '-out',
        pkcs12Path,
        '-passout',
        `pass:${importPassword}`,
      ],
      'Could not create the local E2E signing identity package',
    )
    await runWithPrivateArgument(
      SECURITY_PATH,
      [
        'import',
        pkcs12Path,
        '-k',
        LOCAL_MAC_SIGNING_KEYCHAIN_PATH,
        '-P',
        importPassword,
        '-x',
        '-T',
        '/usr/bin/codesign',
      ],
      'Could not import the local E2E signing identity',
    )
    await runWithPrivateArgument(
      SECURITY_PATH,
      [
        'set-key-partition-list',
        '-S',
        'apple-tool:,apple:,codesign:',
        '-s',
        '-k',
        keychainPassword,
        LOCAL_MAC_SIGNING_KEYCHAIN_PATH,
      ],
      'Could not grant codesign access to the local E2E signing identity',
    )
  } finally {
    await fsp.rm(tempDirectory, { recursive: true, force: true })
  }

  console.log(
    `[mac-local-signing] Created identity ${LOCAL_MAC_SIGNING_IDENTITY_NAME}`,
  )
}

async function withLocalSigningCertificate(callback) {
  let certificatePem
  try {
    const result = await run(SECURITY_PATH, [
      'find-certificate',
      '-c',
      LOCAL_MAC_SIGNING_IDENTITY_NAME,
      '-p',
      LOCAL_MAC_SIGNING_KEYCHAIN_PATH,
    ])
    certificatePem = result.stdout
  } catch (error) {
    if (isSecurityItemNotFound(error)) {
      return null
    }
    throw error
  }

  if (!certificatePem.includes('-----BEGIN CERTIFICATE-----')) {
    throw new Error(
      `Could not export ${LOCAL_MAC_SIGNING_IDENTITY_NAME} from the local E2E signing keychain.`,
    )
  }

  const tempDirectory = await fsp.mkdtemp(
    path.join(os.tmpdir(), 'marbleos-local-signing-trust-'),
  )
  const certificatePath = path.join(tempDirectory, 'certificate.pem')
  try {
    await fsp.writeFile(certificatePath, certificatePem, { mode: 0o600 })
    return await callback(certificatePath)
  } finally {
    await fsp.rm(tempDirectory, { recursive: true, force: true })
  }
}

async function trustLocalSigningIdentity() {
  const trusted = await withLocalSigningCertificate(async (certificatePath) => {
    await run(SECURITY_PATH, [
      'add-trusted-cert',
      '-r',
      'trustRoot',
      '-p',
      'codeSign',
      '-k',
      LOCAL_MAC_SIGNING_KEYCHAIN_PATH,
      certificatePath,
    ])
    return true
  })
  if (!trusted) {
    throw new Error(
      `Local E2E signing certificate was not found: ${LOCAL_MAC_SIGNING_IDENTITY_NAME}`,
    )
  }
  console.log(
    `[mac-local-signing] Trusted ${LOCAL_MAC_SIGNING_IDENTITY_NAME} for local code signing`,
  )
}

async function removeLocalSigningTrust() {
  const removed = await withLocalSigningCertificate(async (certificatePath) => {
    try {
      await run(SECURITY_PATH, ['remove-trusted-cert', certificatePath])
      return true
    } catch (error) {
      if (isSecurityItemNotFound(error)) {
        return false
      }
      throw error
    }
  })
  return removed === true
}

export async function uninstallLocalMacSigningIdentity() {
  requireMacOS()

  let changed = false
  const keychainExists = await pathExists(LOCAL_MAC_SIGNING_KEYCHAIN_PATH)
  if (keychainExists) {
    if (await removeLocalSigningTrust()) {
      changed = true
      console.log(
        `[mac-local-signing] Removed user trust for ${LOCAL_MAC_SIGNING_IDENTITY_NAME}`,
      )
    }
  }

  if (await removeLocalSigningKeychainFromSearchList()) {
    changed = true
    console.log(
      `[mac-local-signing] Removed ${LOCAL_MAC_SIGNING_KEYCHAIN_PATH} from the user keychain search list`,
    )
  }

  if (keychainExists) {
    await run(SECURITY_PATH, [
      'delete-keychain',
      LOCAL_MAC_SIGNING_KEYCHAIN_PATH,
    ])
    changed = true
    console.log(
      `[mac-local-signing] Removed keychain ${LOCAL_MAC_SIGNING_KEYCHAIN_PATH}`,
    )
  }

  if (await pathExists(KEYCHAIN_PASSWORD_PATH)) {
    await fsp.unlink(KEYCHAIN_PASSWORD_PATH)
    changed = true
    console.log(
      `[mac-local-signing] Removed password file ${KEYCHAIN_PASSWORD_PATH}`,
    )
  }

  try {
    await fsp.rmdir(LOCAL_SIGNING_STATE_DIR)
  } catch (error) {
    if (error?.code !== 'ENOENT' && error?.code !== 'ENOTEMPTY') {
      throw error
    }
  }

  if (!changed) {
    console.log('[mac-local-signing] Local E2E signing state is already absent')
  }
}

export async function ensureLocalMacSigningIdentity() {
  requireMacOS()
  const keychainPassword = await readOrCreateKeychainPassword()
  await unlockOrCreateKeychain(keychainPassword)

  let identity = await findLocalSigningIdentity()
  if (!identity) {
    await createLocalSigningIdentity(keychainPassword)
    identity = await findLocalSigningIdentity()
  }
  if (!identity) {
    throw new Error(
      `Local E2E signing identity was not found after setup: ${LOCAL_MAC_SIGNING_IDENTITY_NAME}`,
    )
  }

  let validIdentity = await findLocalSigningIdentity({ validOnly: true })
  if (!validIdentity) {
    await trustLocalSigningIdentity()
    validIdentity = await findLocalSigningIdentity({ validOnly: true })
  }
  if (!validIdentity) {
    throw new Error(
      `Local E2E signing identity is not trusted for code signing: ${LOCAL_MAC_SIGNING_IDENTITY_NAME}`,
    )
  }

  await addLocalSigningKeychainToSearchList()

  return {
    ...validIdentity,
    keychainPath: LOCAL_MAC_SIGNING_KEYCHAIN_PATH,
  }
}

async function readSigningConfig(appPath) {
  const packageJson = JSON.parse(await fsp.readFile(PACKAGE_JSON_PATH, 'utf8'))
  const entitlements = packageJson.build?.mac?.entitlements
  const entitlementsInherit = packageJson.build?.mac?.entitlementsInherit
  const configuredBinaries = packageJson.build?.mac?.binaries
  if (
    typeof entitlements !== 'string' ||
    typeof entitlementsInherit !== 'string' ||
    !Array.isArray(configuredBinaries)
  ) {
    throw new Error('package.json is missing the macOS signing configuration.')
  }

  const binaries = configuredBinaries.map((binaryPath) => {
    if (typeof binaryPath !== 'string' || !binaryPath.startsWith('Contents/')) {
      throw new Error(`Invalid configured macOS binary path: ${binaryPath}`)
    }
    return path.join(appPath, binaryPath)
  })
  for (const binaryPath of binaries) {
    if (!fs.existsSync(binaryPath)) {
      throw new Error(`Packaged app is missing a configured binary: ${binaryPath}`)
    }
  }

  return {
    binaries,
    entitlementsPath: path.resolve(REPO_ROOT, entitlements),
    entitlementsInheritPath: path.resolve(REPO_ROOT, entitlementsInherit),
  }
}

export async function signMacAppForLocalE2E(
  appPath,
  { ignoredPaths = [] } = {},
) {
  requireMacOS()
  const resolvedAppPath = path.resolve(appPath)
  if (path.extname(resolvedAppPath) !== '.app') {
    throw new Error(`Expected a .app bundle path, received: ${resolvedAppPath}`)
  }
  const appStats = await fsp.stat(resolvedAppPath)
  if (!appStats.isDirectory()) {
    throw new Error(`Packaged app is not a directory: ${resolvedAppPath}`)
  }

  const identity = await ensureLocalMacSigningIdentity()
  const signingConfig = await readSigningConfig(resolvedAppPath)
  const ignoredPathSet = new Set(ignoredPaths.map((value) => path.resolve(value)))

  await signAsync({
    app: resolvedAppPath,
    binaries: signingConfig.binaries,
    identity: identity.name,
    identityValidation: false,
    keychain: identity.keychainPath,
    platform: 'darwin',
    type: 'development',
    preAutoEntitlements: false,
    preEmbedProvisioningProfile: false,
    strictVerify: true,
    ignore: (filePath) => ignoredPathSet.has(path.resolve(filePath)),
    optionsForFile: (filePath) => ({
      entitlements:
        filePath === resolvedAppPath
          ? signingConfig.entitlementsPath
          : signingConfig.entitlementsInheritPath,
      hardenedRuntime: true,
      timestamp: 'none',
    }),
  })

  await run('/usr/bin/codesign', [
    '--verify',
    '--deep',
    '--strict',
    '--verbose=2',
    resolvedAppPath,
  ])
  console.log(
    `[mac-local-signing] Signed and verified ${resolvedAppPath} with ${identity.name}`,
  )
  return identity
}

function printUsage() {
  console.log(
    [
      'Usage:',
      '  npm run mac:e2e-signing -- setup',
      '  npm run mac:e2e-signing -- sign /path/to/MarbleOS.app',
      '  npm run mac:e2e-signing -- uninstall',
    ].join('\n'),
  )
}

async function main() {
  const [command, ...args] = process.argv.slice(2)
  if (command === 'setup' && args.length === 0) {
    const identity = await ensureLocalMacSigningIdentity()
    console.log(
      `[mac-local-signing] Ready: ${identity.name} (${identity.hash})`,
    )
    return
  }
  if (command === 'sign' && args.length === 1) {
    await signMacAppForLocalE2E(args[0])
    return
  }
  if (command === 'uninstall' && args.length === 0) {
    await uninstallLocalMacSigningIdentity()
    return
  }

  printUsage()
  process.exitCode = 1
}

const cliPath = process.argv[1]
  ? pathToFileURL(path.resolve(process.argv[1])).href
  : null
if (import.meta.url === cliPath) {
  main().catch((error) => {
    console.error(
      `[mac-local-signing] ${error instanceof Error ? error.message : String(error)}`,
    )
    process.exitCode = 1
  })
}
