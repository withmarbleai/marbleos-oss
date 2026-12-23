function normalizePathValue(value) {
  return typeof value === 'string' ? value.trim() : ''
}

export function detectCodexBinaryCandidate(options = {}) {
  const isPackaged = options.isPackaged === true
  const env = options.env && typeof options.env === 'object' ? options.env : {}
  const fileExists = typeof options.fileExists === 'function' ? options.fileExists : () => false
  const allowDevelopmentOverride = options.allowDevelopmentOverride === true

  if (!isPackaged && allowDevelopmentOverride) {
    const overridePath = normalizePathValue(env.MARBLEOS_CODEX_PATH)
    if (overridePath && fileExists(overridePath)) {
      return {
        path: overridePath,
        source: 'env',
      }
    }
  }

  const bundledPath = normalizePathValue(options.bundledPath)
  if (bundledPath && fileExists(bundledPath)) {
    return {
      path: bundledPath,
      source: 'bundled',
    }
  }

  return null
}

export function buildCodexRuntimeStatus(options = {}) {
  const detectedBinary = options.detectedBinary ?? null
  const bundledNodePath = normalizePathValue(options.bundledNodePath)
  const bundledNodeAvailable = options.bundledNodeAvailable === true

  if (!detectedBinary) {
    return {
      available: false,
      path: null,
      source: 'missing',
      version: null,
      bundledNodePath,
      bundledNodeAvailable,
    }
  }

  return {
    available: true,
    path: detectedBinary.path,
    source: detectedBinary.source,
    version:
      detectedBinary.source === 'bundled' &&
      typeof options.bundledVersion === 'string' &&
      options.bundledVersion.trim()
        ? options.bundledVersion.trim()
        : null,
    bundledNodePath,
    bundledNodeAvailable,
  }
}

function addUniquePathEntry(entries, seen, entry) {
  const normalized = normalizePathValue(entry)
  if (!normalized || seen.has(normalized)) {
    return
  }

  seen.add(normalized)
  entries.push(normalized)
}

export function buildCodexSpawnPathEntries(options = {}) {
  const isPackaged = options.isPackaged === true
  const dirname = typeof options.dirname === 'function' ? options.dirname : () => ''
  const bundledToolchainBinPath = normalizePathValue(options.bundledToolchainBinPath)
  const bundledCodexPath = normalizePathValue(options.bundledCodexPath)
  const codexPath = normalizePathValue(options.codexPath)
  const nodePath = normalizePathValue(options.nodePath)
  const platform = normalizePathValue(options.platform)
  const systemRoot = normalizePathValue(options.systemRoot) || 'C:\\Windows'

  const entries = []
  const seen = new Set()

  addUniquePathEntry(entries, seen, bundledToolchainBinPath)
  if (bundledCodexPath) {
    addUniquePathEntry(entries, seen, dirname(bundledCodexPath))
  }

  if (!isPackaged) {
    if (codexPath) {
      addUniquePathEntry(entries, seen, dirname(codexPath))
    }
    if (nodePath) {
      addUniquePathEntry(entries, seen, dirname(nodePath))
    }
  }

  if (platform === 'win32') {
    addUniquePathEntry(entries, seen, `${systemRoot}\\System32`)
    addUniquePathEntry(entries, seen, systemRoot)
    addUniquePathEntry(entries, seen, `${systemRoot}\\System32\\Wbem`)
    addUniquePathEntry(entries, seen, `${systemRoot}\\System32\\WindowsPowerShell\\v1.0`)
  } else {
    addUniquePathEntry(entries, seen, '/usr/bin')
    addUniquePathEntry(entries, seen, '/bin')
    addUniquePathEntry(entries, seen, '/usr/sbin')
    addUniquePathEntry(entries, seen, '/sbin')
  }

  return entries
}
