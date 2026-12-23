import fs from 'node:fs/promises'
import path from 'node:path'

const IMAGE_MIME_TYPE_BY_EXTENSION = new Map([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
])
const CODEX_IMAGE_DETAIL_META_KEY = 'codex/imageDetail'
export const CODEX_IMAGE_DETAILS = new Set(['auto', 'low', 'high', 'original'])

export function getMcpImageMimeTypeForPath(filePath) {
  const extension = path.extname(filePath || '').toLowerCase()
  return IMAGE_MIME_TYPE_BY_EXTENSION.get(extension) || null
}

export async function readMcpImageFileContent(input = {}) {
  const filePath = typeof input.filePath === 'string' ? input.filePath : ''
  if (!filePath) {
    throw new Error('Image file path is required.')
  }

  const mimeType =
    typeof input.mimeType === 'string' && input.mimeType.trim()
      ? input.mimeType.trim()
      : getMcpImageMimeTypeForPath(filePath)
  if (!mimeType) {
    throw new Error(`Unsupported MCP image file type: ${filePath}`)
  }

  const buffer = await fs.readFile(filePath)
  return {
    ...input,
    path:
      typeof input.path === 'string' && input.path.trim()
        ? input.path.trim()
        : filePath,
    mimeType,
    data: buffer.toString('base64'),
    byteSize: buffer.byteLength,
  }
}

export function getMcpImageStructuredMetadata(image = {}) {
  return {
    ...(typeof image.url === 'string' && image.url ? { url: image.url } : {}),
    ...(typeof image.pageNumber === 'number' ? { pageNumber: image.pageNumber } : {}),
    ...(typeof image.mimeType === 'string' && image.mimeType ? { mimeType: image.mimeType } : {}),
    ...(typeof image.byteSize === 'number' ? { byteSize: image.byteSize } : {}),
    ...(typeof image.width === 'number' ? { width: image.width } : {}),
    ...(typeof image.height === 'number' ? { height: image.height } : {}),
    ...(typeof image.path === 'string' && image.path ? { path: image.path } : {}),
  }
}

export function buildMcpImageContentBlocks(images, options = {}) {
  if (!Array.isArray(images) || images.length === 0) {
    return []
  }

  const titlePrefix =
    typeof options.titlePrefix === 'string' && options.titlePrefix.trim()
      ? options.titlePrefix.trim()
      : 'MCP result image'

  const defaultImageDetail =
    typeof options.imageDetail === 'string' &&
    CODEX_IMAGE_DETAILS.has(options.imageDetail)
      ? options.imageDetail
      : null

  return images.flatMap((image, index) => {
    const imageDetail =
      typeof image.imageDetail === 'string' &&
      CODEX_IMAGE_DETAILS.has(image.imageDetail)
        ? image.imageDetail
        : defaultImageDetail
    const sourceMeta =
      image._meta &&
      typeof image._meta === 'object' &&
      !Array.isArray(image._meta)
        ? image._meta
        : {}
    const imageMeta = imageDetail
      ? { ...sourceMeta, [CODEX_IMAGE_DETAIL_META_KEY]: imageDetail }
      : sourceMeta
    const caption = [
      `${titlePrefix} ${index + 1}:`,
      typeof image.pageNumber === 'number' ? `page: ${image.pageNumber}` : null,
      image.url ? `source_url: ${image.url}` : null,
      image.mimeType ? `mime_type: ${image.mimeType}` : null,
      image.byteSize ? `bytes: ${image.byteSize}` : null,
      image.width && image.height ? `size: ${image.width}x${image.height}` : null,
      image.path ? `reference_path: ${image.path}` : null,
    ].filter(Boolean).join('\n')

    return [
      ...(caption ? [{ type: 'text', text: caption }] : []),
      {
        type: 'image',
        data: image.data,
        mimeType: image.mimeType,
        ...(Object.keys(imageMeta).length > 0 ? { _meta: imageMeta } : {}),
      },
    ]
  })
}
