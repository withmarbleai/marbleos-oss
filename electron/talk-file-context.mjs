import { buildWorkspaceContext } from './workspace-context.mjs'

function getTalkAttachmentSkipMessage(reason) {
  switch (reason) {
    case 'unsupported_format':
      return 'That file type is not supported for Talk attachments yet.'
    case 'filename_only_recursive_item_limit':
      return 'That folder has too many files to attach in full.'
    case 'inline_file_limit':
      return 'Too many files were selected to attach at once.'
    case 'aggregate_size_limit':
    case 'context_size_limit':
      return 'Those attachments are too large to send to Marble.'
    case 'invalid_image_data':
      return 'That image could not be read.'
    case 'unreadable_directory':
    case 'unreadable_entry':
    case 'unreadable_or_conversion_failed':
      return 'Marble could not read that file.'
    case 'office_conversion_failed':
      return 'Marble could not prepare that Office file for Talk.'
    case 'pdf_page_cap_failed':
    case 'pdf_text_extraction_empty':
      return 'Marble could not prepare that PDF for Talk.'
    case 'image_decoder_unavailable':
    case 'image_compression_failed':
      return 'Marble could not prepare that image for Talk.'
    default:
      return 'That file could not be attached.'
  }
}

export async function buildTalkAttachedFileContext({
  workspaceRoot,
  attachedFiles,
  officePdfCacheDirectory,
}) {
  if (!Array.isArray(attachedFiles) || attachedFiles.length === 0) {
    return {
      fileContexts: [],
      workspaceContext: { tree: '', files: [] },
      contextFiles: [],
      skipped: [],
      summary: null,
      timing: null,
    }
  }

  if (typeof workspaceRoot !== 'string' || !workspaceRoot.trim()) {
    throw new Error('Open a workspace before attaching files.')
  }

  const context = await buildWorkspaceContext({
    workspaceRoot,
    rootRelativePaths: attachedFiles.map((file) => file.relativePath),
    officePdfCacheDirectory,
  })

  if (Array.isArray(context.skipped) && context.skipped.length > 0) {
    const skippedFile = context.skipped[0]
    const message = getTalkAttachmentSkipMessage(skippedFile.reason)
    throw new Error(
      `Marble could not attach ${skippedFile.relativePath}: ${message}`,
    )
  }

  const acceptedRootPathSet = new Set(
    (context.fileContexts ?? []).map((fileContext) => fileContext.relativePath),
  )
  const missingFile = attachedFiles.find(
    (file) => !acceptedRootPathSet.has(file.relativePath),
  )
  if (missingFile) {
    throw new Error(`Marble could not attach ${missingFile.relativePath}.`)
  }

  return context
}
