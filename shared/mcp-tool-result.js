function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function readMcpToolResultObject(value) {
  if (isRecord(value)) {
    return value
  }

  if (typeof value !== 'string' || !value.trim()) {
    return null
  }

  try {
    const parsed = JSON.parse(value)
    return isRecord(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function readMcpStructuredContent(result) {
  const resultObject = readMcpToolResultObject(result)
  if (!resultObject) {
    return null
  }

  return isRecord(resultObject.structuredContent)
    ? resultObject.structuredContent
    : isRecord(resultObject.structured_content)
      ? resultObject.structured_content
      : null
}
