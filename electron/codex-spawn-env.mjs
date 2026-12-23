import path from 'node:path'

import {
  MARBLEOS_BUNDLED_PDFCPU_PATH_ENV_VAR,
  MARBLEOS_BUNDLED_PNPM_PATH_ENV_VAR,
  MARBLEOS_NODE_MODULES_PATH_ENV_VAR,
  MARBLEOS_NODE_PACKAGE_CACHE_DIR_ENV_VAR,
  MARBLEOS_NODE_REQUIRE_FROM_ENV_VAR,
} from './node-package-runtime.mjs'

export function setSpawnEnvValue(env, key, value) {
  if (typeof value !== 'string' || value.length === 0) {
    return
  }

  env[key] = value
}

export function buildHermeticCodexSpawnEnv(options) {
  const platform = options.platform || process.platform
  const pathDelimiter = options.pathDelimiter || path.delimiter
  const hostEnv =
    options.hostEnv && typeof options.hostEnv === 'object' ? options.hostEnv : {}
  const homeDirectory = options.homeDirectory || ''
  const tempDirectory = options.tempDirectory || ''
  const pathEntries = Array.isArray(options.pathEntries) ? options.pathEntries : []
  const env = {}

  setSpawnEnvValue(env, 'HOME', homeDirectory)
  setSpawnEnvValue(env, 'TMPDIR', tempDirectory)
  setSpawnEnvValue(env, 'TMP', tempDirectory)
  setSpawnEnvValue(env, 'TEMP', tempDirectory)
  setSpawnEnvValue(env, 'USER', hostEnv.USER)
  setSpawnEnvValue(env, 'LOGNAME', hostEnv.LOGNAME)
  setSpawnEnvValue(env, 'LANG', hostEnv.LANG)
  setSpawnEnvValue(env, 'LC_ALL', hostEnv.LC_ALL)
  setSpawnEnvValue(env, 'LC_CTYPE', hostEnv.LC_CTYPE)

  if (platform === 'win32') {
    const systemRoot = options.systemRoot || 'C:\\Windows'
    setSpawnEnvValue(env, 'SystemRoot', systemRoot)
    setSpawnEnvValue(env, 'windir', systemRoot)
    setSpawnEnvValue(env, 'ComSpec', path.win32.join(systemRoot, 'System32', 'cmd.exe'))
    setSpawnEnvValue(env, 'USERPROFILE', hostEnv.USERPROFILE || homeDirectory)
    setSpawnEnvValue(env, 'APPDATA', hostEnv.APPDATA)
    setSpawnEnvValue(env, 'LOCALAPPDATA', hostEnv.LOCALAPPDATA)
    setSpawnEnvValue(env, 'PROGRAMDATA', hostEnv.PROGRAMDATA)
    setSpawnEnvValue(env, 'HOMEDRIVE', hostEnv.HOMEDRIVE)
    setSpawnEnvValue(env, 'HOMEPATH', hostEnv.HOMEPATH)
    setSpawnEnvValue(env, 'NUMBER_OF_PROCESSORS', hostEnv.NUMBER_OF_PROCESSORS)
    setSpawnEnvValue(env, 'PROCESSOR_ARCHITECTURE', hostEnv.PROCESSOR_ARCHITECTURE)
    setSpawnEnvValue(env, 'PROCESSOR_ARCHITEW6432', hostEnv.PROCESSOR_ARCHITEW6432)
    env.PATHEXT = '.COM;.EXE;.BAT;.CMD'
  }

  env.PATH = pathEntries.join(pathDelimiter)
  env.CODEX_HOME = options.codexHome
  env.HTTP_PROXY = options.proxyUrl
  env.HTTPS_PROXY = options.proxyUrl
  env.ALL_PROXY = options.proxyUrl
  env.http_proxy = options.proxyUrl
  env.https_proxy = options.proxyUrl
  env.all_proxy = options.proxyUrl
  env.NO_PROXY = options.noProxy
  env.no_proxy = options.noProxy
  env.MARBLEOS_BUNDLED_NODE_PATH = options.bundledNodePath
  setSpawnEnvValue(env, MARBLEOS_BUNDLED_PNPM_PATH_ENV_VAR, options.bundledPnpmPath)
  setSpawnEnvValue(env, MARBLEOS_BUNDLED_PDFCPU_PATH_ENV_VAR, options.bundledPdfcpuPath)
  setSpawnEnvValue(
    env,
    MARBLEOS_NODE_PACKAGE_CACHE_DIR_ENV_VAR,
    options.nodePackageCacheDir,
  )
  setSpawnEnvValue(env, MARBLEOS_NODE_MODULES_PATH_ENV_VAR, options.nodeModulesPath)
  setSpawnEnvValue(env, MARBLEOS_NODE_REQUIRE_FROM_ENV_VAR, options.nodeRequireFrom)
  setSpawnEnvValue(env, 'NODE_PATH', options.nodeModulesPath)

  setSpawnEnvValue(env, 'MARBLE_CHATGPT_PROXY_TOKEN', options.chatGptProxyToken)
  setSpawnEnvValue(env, 'OPENAI_API_KEY', options.openAiApiKey)
  setSpawnEnvValue(env, 'ANTHROPIC_API_KEY', options.claudeApiKey)

  return env
}
