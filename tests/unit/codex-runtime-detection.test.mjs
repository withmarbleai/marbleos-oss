import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildCodexRuntimeStatus,
  buildCodexSpawnPathEntries,
  detectCodexBinaryCandidate,
} from '../../electron/codex-runtime-detection.mjs'
import runtimeVersions from '../../shared/runtime-versions.cjs'

const { CODEX_RUNTIME_VERSION } = runtimeVersions

function makeFileExists(paths) {
  const existingPaths = new Set(paths)
  return (candidatePath) => existingPaths.has(candidatePath)
}

test('bundled Codex status reports the pinned build version without probing', () => {
  assert.deepEqual(
    buildCodexRuntimeStatus({
      detectedBinary: {
        path: '/Applications/MarbleOS.app/Contents/Resources/bin/codex',
        source: 'bundled',
      },
      bundledVersion: CODEX_RUNTIME_VERSION,
      bundledNodePath: '/Applications/MarbleOS.app/Contents/Resources/toolchain/bin/node',
      bundledNodeAvailable: true,
    }),
    {
      available: true,
      path: '/Applications/MarbleOS.app/Contents/Resources/bin/codex',
      source: 'bundled',
      version: CODEX_RUNTIME_VERSION,
      bundledNodePath: '/Applications/MarbleOS.app/Contents/Resources/toolchain/bin/node',
      bundledNodeAvailable: true,
    },
  )
})

test('development Codex override status does not claim the bundled version', () => {
  assert.deepEqual(
    buildCodexRuntimeStatus({
      detectedBinary: {
        path: '/dev/override/codex',
        source: 'env',
      },
      bundledVersion: CODEX_RUNTIME_VERSION,
      bundledNodePath: '/repo/resources/toolchain/bin/node',
      bundledNodeAvailable: true,
    }),
    {
      available: true,
      path: '/dev/override/codex',
      source: 'env',
      version: null,
      bundledNodePath: '/repo/resources/toolchain/bin/node',
      bundledNodeAvailable: true,
    },
  )
})

test('development Codex detection honors explicit override first', () => {
  const detected = detectCodexBinaryCandidate({
    isPackaged: false,
    allowDevelopmentOverride: true,
    env: { MARBLEOS_CODEX_PATH: '/dev/override/codex' },
    bundledPath: '/repo/resources/bin/codex',
    fileExists: makeFileExists([
      '/dev/override/codex',
      '/repo/resources/bin/codex',
      '/usr/local/bin/codex',
    ]),
    resolveCodexOnPath: () => '/usr/local/bin/codex',
  })

  assert.deepEqual(detected, {
    path: '/dev/override/codex',
    source: 'env',
  })
})

test('development Codex detection ignores override unless explicitly enabled', () => {
  const detected = detectCodexBinaryCandidate({
    isPackaged: false,
    env: { MARBLEOS_CODEX_PATH: '/dev/override/codex' },
    bundledPath: '/repo/resources/bin/codex',
    fileExists: makeFileExists([
      '/dev/override/codex',
      '/repo/resources/bin/codex',
    ]),
  })

  assert.deepEqual(detected, {
    path: '/repo/resources/bin/codex',
    source: 'bundled',
  })
})

test('development Codex detection does not use PATH when repo resources are absent', () => {
  const detected = detectCodexBinaryCandidate({
    isPackaged: false,
    env: {},
    bundledPath: '/repo/resources/bin/codex',
    fileExists: makeFileExists(['/usr/local/bin/codex']),
    resolveCodexOnPath: () => '/usr/local/bin/codex',
  })

  assert.equal(detected, null)
})

test('packaged Codex detection ignores dev override and PATH', () => {
  const detected = detectCodexBinaryCandidate({
    isPackaged: true,
    env: { MARBLEOS_CODEX_PATH: '/dev/override/codex' },
    bundledPath: '/Applications/MarbleOS.app/Contents/Resources/bin/codex',
    fileExists: makeFileExists(['/dev/override/codex', '/usr/local/bin/codex']),
    resolveCodexOnPath: () => '/usr/local/bin/codex',
  })

  assert.equal(detected, null)
})

test('packaged Codex detection uses bundled runtime only', () => {
  const detected = detectCodexBinaryCandidate({
    isPackaged: true,
    env: { MARBLEOS_CODEX_PATH: '/dev/override/codex' },
    bundledPath: '/Applications/MarbleOS.app/Contents/Resources/bin/codex',
    fileExists: makeFileExists([
      '/dev/override/codex',
      '/usr/local/bin/codex',
      '/Applications/MarbleOS.app/Contents/Resources/bin/codex',
    ]),
    resolveCodexOnPath: () => '/usr/local/bin/codex',
  })

  assert.deepEqual(detected, {
    path: '/Applications/MarbleOS.app/Contents/Resources/bin/codex',
    source: 'bundled',
  })
})

test('development bundled Codex spawn PATH matches packaged runtime directories', () => {
  assert.deepEqual(
    buildCodexSpawnPathEntries({
      isPackaged: false,
      platform: 'darwin',
      bundledToolchainBinPath: '/repo/resources/toolchain/bin',
      bundledCodexPath: '/repo/resources/bin/codex',
      codexPath: '',
      nodePath: '',
      dirname: (candidatePath) => candidatePath.replace(/\/[^/]+$/, ''),
    }),
    [
      '/repo/resources/toolchain/bin',
      '/repo/resources/bin',
      '/usr/bin',
      '/bin',
      '/usr/sbin',
      '/sbin',
    ],
  )
})

test('development override Codex spawn PATH includes override Codex and Node directories', () => {
  assert.deepEqual(
    buildCodexSpawnPathEntries({
      isPackaged: false,
      platform: 'darwin',
      bundledToolchainBinPath: '/repo/resources/toolchain/bin',
      bundledCodexPath: '/repo/resources/bin/codex',
      codexPath: '/Users/example/.bun/bin/codex',
      nodePath: '/Users/example/.nvm/versions/node/v24.4.1/bin/node',
      dirname: (candidatePath) => candidatePath.replace(/\/[^/]+$/, ''),
    }),
    [
      '/repo/resources/toolchain/bin',
      '/repo/resources/bin',
      '/Users/example/.bun/bin',
      '/Users/example/.nvm/versions/node/v24.4.1/bin',
      '/usr/bin',
      '/bin',
      '/usr/sbin',
      '/sbin',
    ],
  )
})

test('packaged Codex spawn PATH excludes dev Codex and Node directories', () => {
  assert.deepEqual(
    buildCodexSpawnPathEntries({
      isPackaged: true,
      platform: 'darwin',
      bundledToolchainBinPath: '/Applications/MarbleOS.app/Contents/Resources/toolchain/bin',
      bundledCodexPath: '/Applications/MarbleOS.app/Contents/Resources/bin/codex',
      codexPath: '/Users/example/.bun/bin/codex',
      nodePath: '/Users/example/.nvm/versions/node/v24.4.1/bin/node',
      dirname: (candidatePath) => candidatePath.replace(/\/[^/]+$/, ''),
    }),
    [
      '/Applications/MarbleOS.app/Contents/Resources/toolchain/bin',
      '/Applications/MarbleOS.app/Contents/Resources/bin',
      '/usr/bin',
      '/bin',
      '/usr/sbin',
      '/sbin',
    ],
  )
})

test('Codex spawn PATH builder tolerates omitted dirname helper', () => {
  assert.deepEqual(
    buildCodexSpawnPathEntries({
      isPackaged: false,
      platform: 'darwin',
      bundledToolchainBinPath: '/repo/resources/toolchain/bin',
      bundledCodexPath: '/repo/resources/bin/codex',
      codexPath: '/Users/example/.bun/bin/codex',
      nodePath: '/Users/example/.nvm/versions/node/v24.4.1/bin/node',
    }),
    [
      '/repo/resources/toolchain/bin',
      '/usr/bin',
      '/bin',
      '/usr/sbin',
      '/sbin',
    ],
  )
})
