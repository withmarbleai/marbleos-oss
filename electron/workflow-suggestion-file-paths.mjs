export function sanitizeSuggestionFilePaths(value, options = {}) {
  const eligibleFileContexts = Array.isArray(options.eligibleFileContexts)
    ? options.eligibleFileContexts
    : []
  const eligiblePaths = new Set(
    eligibleFileContexts
      .map((file) => (typeof file?.relativePath === 'string' ? file.relativePath.trim() : ''))
      .filter(Boolean),
  )

  if (!Array.isArray(value)) {
    return []
  }

  const filePaths = []
  const seen = new Set()

  for (const rawFilePath of value) {
    if (typeof rawFilePath !== 'string') {
      continue
    }

    const filePath = rawFilePath.trim()
    if (!filePath || seen.has(filePath) || !eligiblePaths.has(filePath)) {
      continue
    }

    seen.add(filePath)
    filePaths.push(filePath)
  }

  return filePaths
}
