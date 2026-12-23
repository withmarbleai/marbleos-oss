export type ArtifactImageSelection = {
  x: number
  y: number
  width: number
  height: number
  imageWidth: number
  imageHeight: number
  normalizedX: number
  normalizedY: number
  normalizedWidth: number
  normalizedHeight: number
}

export type ArtifactImageRefinementRequest = {
  artifactPath: string
  artifactTitle: string
  prompt: string
  selection: ArtifactImageSelection
  fullImage: CodexRunImageContext
  selectedImage: CodexRunImageContext
  revisionState?: ArtifactRevisionState | null
}

export type WorkflowArtifactImageRefinementRequest =
  ArtifactImageRefinementRequest & {
    taskId?: string
    threadId: string
    appId: string | null
    label: string
    outputDirectoryRelativePath?: string | null
  }

function normalizeArtifactPath(value: string) {
  return value.trim().replace(/^\/+/, '')
}

function getToolSelection(selection: ArtifactImageSelection) {
  return {
    x: selection.x,
    y: selection.y,
    width: selection.width,
    height: selection.height,
  }
}

function getPreviousRevisionWorkspacePath(
  revisionState: ArtifactRevisionState | null | undefined,
) {
  if (!revisionState || revisionState.currentRevisionIndex <= 0) {
    return ''
  }

  const previousRevision =
    revisionState.revisions[revisionState.currentRevisionIndex - 1]
  return typeof previousRevision?.workspacePath === 'string'
    ? previousRevision.workspacePath.trim()
    : ''
}

function formatToolSelection(selection: ArtifactImageSelection) {
  const toolSelection = getToolSelection(selection)
  return `x=${toolSelection.x}, y=${toolSelection.y}, width=${toolSelection.width}, height=${toolSelection.height}`
}

export function buildArtifactImageRefinementPrompt(
  input: ArtifactImageRefinementRequest,
) {
  const artifactPath = normalizeArtifactPath(input.artifactPath)
  const userPrompt = input.prompt.trim()
  const previousRevisionPath = getPreviousRevisionWorkspacePath(input.revisionState)
  const lines = [
    'Image refinement request.',
    '',
    `User request: ${userPrompt}`,
    `Target artifact: ${artifactPath}`,
    `Artifact title: ${input.artifactTitle.trim() || artifactPath}`,
    `Selected pixel rectangle: x=${input.selection.x}, y=${input.selection.y}, width=${input.selection.width}, height=${input.selection.height}.`,
    `Source image size: ${input.selection.imageWidth}x${input.selection.imageHeight}.`,
    `Normalized selected rectangle: x=${input.selection.normalizedX}, y=${input.selection.normalizedY}, width=${input.selection.normalizedWidth}, height=${input.selection.normalizedHeight}.`,
    '',
    'Attached image context:',
    '1. Full current generated artifact image.',
    '2. Cropped visual context for the selected region.',
    '',
    'Do not ask the user to select an area; the user already selected the pixel rectangle above in the UI.',
    'Call marble_tools.generate_graphic_with_gpt_image for this turn. Use masked edit mode by passing inputPath and selection.',
    `Use this selected pixel rectangle as the MCP selection argument: ${formatToolSelection(input.selection)}.`,
    'Choose inputPath, outputPath, and referencePaths yourself from the current artifact, user request, hidden image context, revision context, and any uploaded or reference image paths available in the thread.',
    'Write the MCP prompt yourself from the user request, selected region, full image, cropped selected-region image, and any relevant reference images already available in the thread.',
    'Do not copy the user request directly as the MCP prompt. Phrase the MCP prompt as the image-model instruction for what to paint inside the selected mask and what visual details should be preserved.',
    'Append referencePaths when they help satisfy the user request, such as uploaded image paths the user refers to or prior revision paths needed for restore or comparison.',
  ]

  if (previousRevisionPath) {
    lines.push(
      '',
      `Previous revision path: ${previousRevisionPath}`,
      'Consider the previous revision path as a reference when the user asks to restore, compare, or match an earlier detail.',
    )
  }

  lines.push(
    '',
    'After the tool succeeds, reply briefly and mention the saved image path.',
  )

  return lines.join('\n')
}

export function buildArtifactImageRefinementHiddenImages(
  input: ArtifactImageRefinementRequest,
) {
  return [input.fullImage, input.selectedImage]
}

export function withGraphicCapabilityAppId(appId: string | null) {
  const groupIds = new Set(
    (appId ?? '')
      .split('+')
      .map((groupId) => groupId.trim())
      .filter(Boolean),
  )
  groupIds.add('__builtin_svg')
  return Array.from(groupIds).join('+')
}
