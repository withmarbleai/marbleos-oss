export type WorkspaceFileViewMode = 'preview' | 'raw'

export function getWorkspaceFileBaseName(path: string | null) {
  if (!path) {
    return 'Select a file'
  }

  return path.split('/').pop() ?? path
}

export function getWorkspaceFileExtensionLabel(path: string | null) {
  const fileName = getWorkspaceFileBaseName(path)
  const extensionStart = fileName.lastIndexOf('.')

  if (extensionStart <= 0 || extensionStart === fileName.length - 1) {
    return ''
  }

  return fileName.slice(extensionStart + 1).toUpperCase()
}

export function getWorkspaceFileDisplayTitle(
  path: string | null,
  fallbackLabel = '',
) {
  const fileName = getWorkspaceFileBaseName(path)
  const extensionStart = fileName.lastIndexOf('.')
  const withoutExtension =
    extensionStart > 0 ? fileName.slice(0, extensionStart) : fileName
  const words = withoutExtension.replace(/[-_]+/g, ' ').trim()

  if (!words) {
    return fallbackLabel || fileName
  }

  return words
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export function isMacDesktopPlatform() {
  if (typeof navigator === 'undefined') {
    return false
  }

  return `${navigator.platform} ${navigator.userAgent}`.toLowerCase().includes('mac')
}

export function getWorkspaceFileLocationActionLabel() {
  const platform =
    typeof navigator === 'undefined'
      ? ''
      : `${navigator.platform} ${navigator.userAgent}`.toLowerCase()

  if (isMacDesktopPlatform()) {
    return 'View in Finder'
  }

  if (platform.includes('win')) {
    return 'View in File Explorer'
  }

  return 'View in Folder'
}

export function isSpreadsheetFile(path: string) {
  return /\.(csv|tsv|xlsx|xls)$/i.test(path)
}

export function isDelimitedSpreadsheetFile(path: string) {
  return /\.(csv|tsv)$/i.test(path)
}

export function isMarkdownFile(path: string) {
  return /\.(md|markdown|mkd)$/i.test(path)
}

export function isSvgFile(path: string) {
  return /\.svg$/i.test(path)
}

export function isHtmlFile(path: string) {
  return /\.html?$/i.test(path)
}

export function isPdfFile(path: string) {
  return /\.pdf$/i.test(path)
}

export function isOfficeDocumentFile(path: string) {
  return /\.(doc|docm|docx|dot|dotm|dotx|pot|potm|potx|pps|ppsm|ppsx|ppt|pptm|pptx)$/i.test(
    path,
  )
}

export function isPdfPreviewContent(path: string | null, file: FileContents | null) {
  if (path && isPdfFile(path)) {
    return true
  }

  return file?.encoding === 'base64' && file.mimeType === 'application/pdf'
}

export function isImageFile(path: string) {
  return /\.(avif|bmp|gif|ico|jpe?g|png|tiff?|webp)$/i.test(path)
}

export function isSupportedImageRefinementFile(path: string) {
  return /\.(jpe?g|png|webp)$/i.test(path)
}

export function isDocumentSidePreviewFile(path: string) {
  return (
    isPdfFile(path) ||
    isOfficeDocumentFile(path) ||
    isSpreadsheetFile(path) ||
    isMarkdownFile(path) ||
    isHtmlFile(path)
  )
}

export function isInlineVisualPreviewFile(path: string) {
  return isImageFile(path) || isSvgFile(path)
}
