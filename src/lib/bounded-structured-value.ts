export const MCP_DISPLAY_TEXT_LIMIT_BYTES = 1024 * 1024

const OMITTED_CONTENT_NOTICE =
  '\n\n[Additional content omitted from this display after 1 MiB. The complete value is still saved in the run event.]'
const OMITTED_CONTENT_NOTICE_BYTES = new TextEncoder().encode(OMITTED_CONTENT_NOTICE).length
const OUTPUT_CHUNK_SIZE = 8192

function getUtf8ByteLength(codePoint: number) {
  if (codePoint <= 0x7f) {
    return 1
  }
  if (codePoint <= 0x7ff) {
    return 2
  }
  if (codePoint <= 0xffff) {
    return 3
  }
  return 4
}

class BoundedTextWriter {
  private readonly contentByteLimit: number
  private readonly chunks: string[] = []
  private pendingChunk = ''
  private byteLength = 0

  truncated = false

  constructor(byteLimit: number) {
    this.contentByteLimit = Math.max(0, byteLimit - OMITTED_CONTENT_NOTICE_BYTES)
  }

  append(value: string) {
    for (let index = 0; index < value.length;) {
      const codePoint = value.codePointAt(index)
      if (codePoint === undefined) {
        break
      }

      const character = String.fromCodePoint(codePoint)
      const characterByteLength = getUtf8ByteLength(codePoint)
      if (this.byteLength + characterByteLength > this.contentByteLimit) {
        this.truncated = true
        return false
      }

      this.pendingChunk += character
      this.byteLength += characterByteLength
      index += character.length

      if (this.pendingChunk.length >= OUTPUT_CHUNK_SIZE) {
        this.chunks.push(this.pendingChunk)
        this.pendingChunk = ''
      }
    }

    return true
  }

  finish() {
    if (this.pendingChunk) {
      this.chunks.push(this.pendingChunk)
    }
    if (this.truncated) {
      this.chunks.push(OMITTED_CONTENT_NOTICE)
    }
    return this.chunks.join('')
  }
}

function appendJsonString(writer: BoundedTextWriter, value: string) {
  if (!writer.append('"')) {
    return false
  }

  for (let index = 0; index < value.length;) {
    const codePoint = value.codePointAt(index)
    if (codePoint === undefined) {
      break
    }

    const character = String.fromCodePoint(codePoint)
    index += character.length

    let displayedCharacter = character
    switch (character) {
      case '"':
        displayedCharacter = '\\"'
        break
      case '\\':
        displayedCharacter = '\\\\'
        break
      case '\b':
        displayedCharacter = '\\b'
        break
      case '\f':
        displayedCharacter = '\\f'
        break
      case '\n':
        displayedCharacter = '\\n'
        break
      case '\r':
        displayedCharacter = '\\r'
        break
      case '\t':
        displayedCharacter = '\\t'
        break
      default:
        if (codePoint < 0x20) {
          displayedCharacter = `\\u${codePoint.toString(16).padStart(4, '0')}`
        }
    }

    if (!writer.append(displayedCharacter)) {
      return false
    }
  }

  return writer.append('"')
}

function appendIndent(writer: BoundedTextWriter, depth: number) {
  return writer.append('  '.repeat(depth))
}

function isOmittedJsonValue(value: unknown) {
  return value === undefined || typeof value === 'function' || typeof value === 'symbol'
}

function appendJsonValue(
  writer: BoundedTextWriter,
  value: unknown,
  depth: number,
  ancestors: WeakSet<object>,
): boolean {
  if (writer.truncated) {
    return false
  }

  if (value === null) {
    return writer.append('null')
  }

  if (typeof value === 'string') {
    return appendJsonString(writer, value)
  }

  if (typeof value === 'number') {
    return writer.append(Number.isFinite(value) ? String(value) : 'null')
  }

  if (typeof value === 'boolean') {
    return writer.append(value ? 'true' : 'false')
  }

  if (typeof value === 'bigint') {
    return writer.append(String(value))
  }

  if (isOmittedJsonValue(value)) {
    return writer.append(String(value))
  }

  if (typeof value !== 'object') {
    return writer.append(String(value))
  }

  if (ancestors.has(value)) {
    return appendJsonString(writer, '[Circular]')
  }
  ancestors.add(value)

  if (Array.isArray(value)) {
    if (!writer.append('[')) {
      return false
    }
    for (let index = 0; index < value.length; index += 1) {
      if (index > 0 && !writer.append(',')) {
        return false
      }
      if (!writer.append('\n') || !appendIndent(writer, depth + 1)) {
        return false
      }
      const item = isOmittedJsonValue(value[index]) ? null : value[index]
      if (!appendJsonValue(writer, item, depth + 1, ancestors)) {
        return false
      }
    }
    if (value.length > 0 && (!writer.append('\n') || !appendIndent(writer, depth))) {
      return false
    }
    ancestors.delete(value)
    return writer.append(']')
  }

  if (!writer.append('{')) {
    return false
  }

  let writtenPropertyCount = 0
  for (const key in value) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) {
      continue
    }

    const propertyValue = (value as Record<string, unknown>)[key]
    if (isOmittedJsonValue(propertyValue)) {
      continue
    }

    if (writtenPropertyCount > 0 && !writer.append(',')) {
      return false
    }
    if (!writer.append('\n') || !appendIndent(writer, depth + 1)) {
      return false
    }
    if (!appendJsonString(writer, key) || !writer.append(': ')) {
      return false
    }
    if (!appendJsonValue(writer, propertyValue, depth + 1, ancestors)) {
      return false
    }
    writtenPropertyCount += 1
  }

  if (writtenPropertyCount > 0 && (!writer.append('\n') || !appendIndent(writer, depth))) {
    return false
  }
  ancestors.delete(value)
  return writer.append('}')
}

export function formatBoundedStructuredValue(
  value: unknown,
  byteLimit = MCP_DISPLAY_TEXT_LIMIT_BYTES,
) {
  if (value == null) {
    return null
  }

  const writer = new BoundedTextWriter(byteLimit)
  if (typeof value === 'string') {
    writer.append(value)
  } else {
    appendJsonValue(writer, value, 0, new WeakSet())
  }
  return writer.finish()
}
