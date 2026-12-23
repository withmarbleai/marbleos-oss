import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'

import {
  buildBundledNpxLaunch,
  getDefaultNodePackageRuntimePaths,
  normalizeNodePackageSpec,
  normalizeNodePackageSpecs,
  readNodePackageRuntimeInfo,
} from '../../electron/node-package-runtime.mjs'

test('Windows npx launches its JavaScript CLI through bundled Node', () => {
  assert.deepEqual(
    buildBundledNpxLaunch({
      platform: 'win32',
      nodePath: 'C:\\MarbleOS\\toolchain\\bin\\node.exe',
      npxPath: 'C:\\MarbleOS\\toolchain\\bin\\npx.cmd',
      npxCliPath: 'C:\\MarbleOS\\toolchain\\lib\\node_modules\\npm\\bin\\npx-cli.js',
    }),
    {
      command: 'C:\\MarbleOS\\toolchain\\bin\\node.exe',
      argsPrefix: [
        'C:\\MarbleOS\\toolchain\\lib\\node_modules\\npm\\bin\\npx-cli.js',
      ],
    },
  )
})

test('non-Windows npx launches the bundled executable directly', () => {
  assert.deepEqual(
    buildBundledNpxLaunch({
      platform: 'darwin',
      nodePath: '/MarbleOS/toolchain/bin/node',
      npxPath: '/MarbleOS/toolchain/bin/npx',
      npxCliPath: '/MarbleOS/toolchain/lib/node_modules/npm/bin/npx-cli.js',
    }),
    {
      command: '/MarbleOS/toolchain/bin/npx',
      argsPrefix: [],
    },
  )
})

test('node package runtime paths derive from app env', () => {
  const packageCacheDir =
    '/Users/example/Library/Application Support/MarbleOS/codex-node-packages'
  const paths = getDefaultNodePackageRuntimePaths({
    MARBLEOS_BUNDLED_NODE_PATH:
      '/Applications/MarbleOS.app/Contents/Resources/toolchain/bin/node',
    MARBLEOS_BUNDLED_PDFCPU_PATH:
      '/Applications/MarbleOS.app/Contents/Resources/bin/pdfcpu',
    MARBLEOS_NODE_PACKAGE_CACHE_DIR: packageCacheDir,
  })

  assert.equal(
    paths.pnpmCliPath,
    path.resolve(
      '/Applications/MarbleOS.app/Contents/Resources/toolchain/bin',
      '..',
      'lib',
      'node_modules',
      'pnpm',
      'bin',
      'pnpm.cjs',
    ),
  )
  assert.equal(
    paths.packageJsonPath,
    path.join(path.resolve(packageCacheDir), 'package.json'),
  )
  assert.equal(
    paths.pdfcpuPath,
    '/Applications/MarbleOS.app/Contents/Resources/bin/pdfcpu',
  )
  assert.equal(
    paths.nodeModulesPath,
    path.join(path.resolve(packageCacheDir), 'node_modules'),
  )
  assert.equal(paths.requireFrom, paths.packageJsonPath)
})

test('node package runtime info reports bundled binaries', async () => {
  const info = await readNodePackageRuntimeInfo({
    nodePath: '',
    pnpmCliPath: '',
    pdfcpuPath: '/missing/pdfcpu',
    packageCacheDir: '/missing/codex-node-packages',
    packageJsonPath: '/missing/codex-node-packages/package.json',
    nodeModulesPath: '/missing/codex-node-packages/node_modules',
    pnpmStorePath: '/missing/codex-node-packages/.pnpm-store',
    requireFrom: '/missing/codex-node-packages/package.json',
  })

  assert.equal(info.bundledBinaries.pdfcpu.path, '/missing/pdfcpu')
  assert.equal(info.bundledBinaries.pdfcpu.available, false)
})

test('node package runtime honors explicit pnpm env path', () => {
  const paths = getDefaultNodePackageRuntimePaths({
    MARBLEOS_BUNDLED_NODE_PATH: '/app/resources/toolchain/bin/node',
    MARBLEOS_BUNDLED_PNPM_PATH: '/custom/pnpm.cjs',
    MARBLEOS_NODE_PACKAGE_CACHE_DIR: '/app-data/codex-node-packages',
  })

  assert.equal(paths.pnpmCliPath, '/custom/pnpm.cjs')
})

test('node package specs are normalized and deduped', () => {
  assert.equal(normalizeNodePackageSpec(' pdf-lib '), 'pdf-lib')
  assert.deepEqual(
    normalizeNodePackageSpecs([
      'pdf-lib',
      '@scope/package@1.2.3',
      'alias@npm:pdf-lib@1.17.1',
      'pdf-lib',
    ]),
    ['pdf-lib', '@scope/package@1.2.3', 'alias@npm:pdf-lib@1.17.1'],
  )
})

test('node package specs reject command-shaped input', () => {
  assert.throws(() => normalizeNodePackageSpec(''), /must not be empty/)
  assert.throws(() => normalizeNodePackageSpec('pdf lib'), /whitespace/)
  assert.throws(() => normalizeNodePackageSpec('--filter'), /must not start/)
  assert.throws(() => normalizeNodePackageSpec('pdf-lib\nleft-pad'), /whitespace/)
})
