import assert from 'node:assert/strict'
import test from 'node:test'

import { buildHermeticCodexSpawnEnv } from '../../electron/codex-spawn-env.mjs'

test('Codex spawn env only includes allowlisted host keys', () => {
  const env = buildHermeticCodexSpawnEnv({
    platform: 'darwin',
    pathDelimiter: ':',
    hostEnv: {
      PATH: '/usr/local/bin:/opt/homebrew/bin',
      ACCESS_TOKEN: 'unselected-plan-token',
      OPENAI_API_KEY: 'leaked-openai-key',
      ANTHROPIC_API_KEY: 'leaked-claude-key',
      SECRET_DATABASE_URL: 'postgres://example',
      USER: 'akilan',
      LOGNAME: 'akilan',
      LANG: 'en_US.UTF-8',
    },
    homeDirectory: '/Users/example',
    tempDirectory: '/tmp/marble',
    pathEntries: [
      '/Applications/MarbleOS.app/Contents/Resources/toolchain/bin',
      '/Applications/MarbleOS.app/Contents/Resources/bin',
      '/usr/bin',
      '/bin',
    ],
    codexHome: '/Users/example/Library/Application Support/MarbleOS/codex-home',
    proxyUrl: 'http://marbleos:token@127.0.0.1:12345',
    noProxy: 'localhost,127.0.0.1,::1',
    bundledNodePath: '/Applications/MarbleOS.app/Contents/Resources/toolchain/bin/node',
    bundledPnpmPath:
      '/Applications/MarbleOS.app/Contents/Resources/toolchain/lib/node_modules/pnpm/bin/pnpm.cjs',
    bundledPdfcpuPath: '/Applications/MarbleOS.app/Contents/Resources/bin/pdfcpu',
    nodePackageCacheDir:
      '/Users/example/Library/Application Support/MarbleOS/codex-node-packages',
    nodeModulesPath:
      '/Users/example/Library/Application Support/MarbleOS/codex-node-packages/node_modules',
    nodeRequireFrom:
      '/Users/example/Library/Application Support/MarbleOS/codex-node-packages/package.json',
    openAiApiKey: 'selected-openai-key',
    claudeApiKey: '',
  })

  assert.equal(
    env.PATH,
    [
      '/Applications/MarbleOS.app/Contents/Resources/toolchain/bin',
      '/Applications/MarbleOS.app/Contents/Resources/bin',
      '/usr/bin',
      '/bin',
    ].join(':'),
  )
  assert.equal(env.ACCESS_TOKEN, undefined)
  assert.equal(env.OPENAI_API_KEY, 'selected-openai-key')
  assert.equal(env.ANTHROPIC_API_KEY, undefined)
  assert.equal(env.SECRET_DATABASE_URL, undefined)
  assert.equal(env.CODEX_HOME, '/Users/example/Library/Application Support/MarbleOS/codex-home')
  assert.equal(env.HTTP_PROXY, 'http://marbleos:token@127.0.0.1:12345')
  assert.equal(env.NO_PROXY, 'localhost,127.0.0.1,::1')
  assert.equal(
    env.MARBLEOS_BUNDLED_PNPM_PATH,
    '/Applications/MarbleOS.app/Contents/Resources/toolchain/lib/node_modules/pnpm/bin/pnpm.cjs',
  )
  assert.equal(
    env.MARBLEOS_BUNDLED_PDFCPU_PATH,
    '/Applications/MarbleOS.app/Contents/Resources/bin/pdfcpu',
  )
  assert.equal(
    env.MARBLEOS_NODE_PACKAGE_CACHE_DIR,
    '/Users/example/Library/Application Support/MarbleOS/codex-node-packages',
  )
  assert.equal(
    env.NODE_PATH,
    '/Users/example/Library/Application Support/MarbleOS/codex-node-packages/node_modules',
  )
  assert.equal(
    env.MARBLEOS_NODE_REQUIRE_FROM,
    '/Users/example/Library/Application Support/MarbleOS/codex-node-packages/package.json',
  )
})

test('Windows Codex spawn env uses deterministic system values', () => {
  const env = buildHermeticCodexSpawnEnv({
    platform: 'win32',
    pathDelimiter: ';',
    hostEnv: {
      Path: 'C:\\Users\\Example\\bin',
      USERPROFILE: 'C:\\Users\\Example',
      APPDATA: 'C:\\Users\\Example\\AppData\\Roaming',
      LOCALAPPDATA: 'C:\\Users\\Example\\AppData\\Local',
      PROGRAMDATA: 'C:\\ProgramData',
      PROCESSOR_ARCHITECTURE: 'AMD64',
    },
    homeDirectory: 'C:\\Users\\Example',
    tempDirectory: 'C:\\Users\\Example\\AppData\\Local\\Temp',
    systemRoot: 'C:\\Windows',
    pathEntries: [
      'C:\\Program Files\\MarbleOS\\resources\\toolchain\\bin',
      'C:\\Program Files\\MarbleOS\\resources\\bin',
      'C:\\Windows\\System32',
    ],
    codexHome: 'C:\\Users\\Example\\AppData\\Roaming\\MarbleOS\\codex-home',
    proxyUrl: 'http://marbleos:token@127.0.0.1:12345',
    noProxy: 'localhost,127.0.0.1,::1',
    bundledNodePath: 'C:\\Program Files\\MarbleOS\\resources\\toolchain\\bin\\node.exe',
    bundledPnpmPath:
      'C:\\Program Files\\MarbleOS\\resources\\toolchain\\lib\\node_modules\\pnpm\\bin\\pnpm.cjs',
    bundledPdfcpuPath: 'C:\\Program Files\\MarbleOS\\resources\\bin\\pdfcpu.exe',
    nodePackageCacheDir:
      'C:\\Users\\Example\\AppData\\Roaming\\MarbleOS\\codex-node-packages',
    nodeModulesPath:
      'C:\\Users\\Example\\AppData\\Roaming\\MarbleOS\\codex-node-packages\\node_modules',
    nodeRequireFrom:
      'C:\\Users\\Example\\AppData\\Roaming\\MarbleOS\\codex-node-packages\\package.json',
  })

  assert.equal(
    env.PATH,
    [
      'C:\\Program Files\\MarbleOS\\resources\\toolchain\\bin',
      'C:\\Program Files\\MarbleOS\\resources\\bin',
      'C:\\Windows\\System32',
    ].join(';'),
  )
  assert.equal(env.PATHEXT, '.COM;.EXE;.BAT;.CMD')
  assert.equal(env.ComSpec, 'C:\\Windows\\System32\\cmd.exe')
  assert.equal(env.Path, undefined)
  assert.equal(
    env.MARBLEOS_BUNDLED_PNPM_PATH,
    'C:\\Program Files\\MarbleOS\\resources\\toolchain\\lib\\node_modules\\pnpm\\bin\\pnpm.cjs',
  )
  assert.equal(
    env.MARBLEOS_BUNDLED_PDFCPU_PATH,
    'C:\\Program Files\\MarbleOS\\resources\\bin\\pdfcpu.exe',
  )
  assert.equal(
    env.MARBLEOS_NODE_MODULES_PATH,
    'C:\\Users\\Example\\AppData\\Roaming\\MarbleOS\\codex-node-packages\\node_modules',
  )
  assert.equal(
    env.NODE_PATH,
    'C:\\Users\\Example\\AppData\\Roaming\\MarbleOS\\codex-node-packages\\node_modules',
  )
})

test('a ChatGPT plan child receives a local capability without the OAuth token', () => {
  const env = buildHermeticCodexSpawnEnv({
    hostEnv: { OPENAI_API_KEY: 'user-key', ANTHROPIC_API_KEY: 'claude-key', ACCESS_TOKEN: 'plan-token' },
    chatGptProxyToken: 'child-token',
  })
  assert.equal(env.ACCESS_TOKEN, undefined)
  assert.equal(env.MARBLE_CHATGPT_PROXY_TOKEN, 'child-token')
  assert.equal(env.OPENAI_API_KEY, undefined)
  assert.equal(env.ANTHROPIC_API_KEY, undefined)
})
