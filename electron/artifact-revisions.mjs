import fs from 'node:fs'
import path from 'node:path'

import {
  ARTIFACT_REVISIONS_DIRECTORY,
  isArtifactRevisionPath,
} from '../shared/artifact-revision-paths.js'

const MANIFEST_VERSION = 1
const REVISION_ID_WIDTH = 3

function toWorkspacePath(value) {
  return value.replace(/\\/g, '/')
}

function joinWorkspaceRelativePath(...parts) {
  return parts
    .filter((part) => typeof part === 'string' && part.trim())
    .map((part) => toWorkspacePath(part).replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/')
}

function assertInsideWorkspace(workspaceRoot, targetPath) {
  const resolvedRoot = path.resolve(workspaceRoot)
  const resolvedTarget = path.resolve(resolvedRoot, targetPath)
  const relative = path.relative(resolvedRoot, resolvedTarget)

  if (relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))) {
    return resolvedTarget
  }

  throw new Error('Artifact revision path must be inside the workspace.')
}

function resolveArtifactPath(workspaceRoot, artifactPath) {
  const rawPath = typeof artifactPath === 'string' ? artifactPath.trim() : ''
  if (!rawPath) {
    throw new Error('artifactPath is required.')
  }

  const absolutePath = path.isAbsolute(rawPath)
    ? assertInsideWorkspace(workspaceRoot, path.relative(workspaceRoot, rawPath))
    : assertInsideWorkspace(workspaceRoot, rawPath)

  const relativePath = toWorkspacePath(path.relative(path.resolve(workspaceRoot), absolutePath))
  if (!relativePath || relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    throw new Error('Artifact revision path must be inside the workspace.')
  }

  if (isArtifactRevisionPath(relativePath)) {
    throw new Error('Artifact revisions cannot be recorded for hidden revision files.')
  }

  return { absolutePath, relativePath }
}

function getRevisionPaths(workspaceRoot, artifactPath) {
  const artifact = resolveArtifactPath(workspaceRoot, artifactPath)
  const artifactParentAbsolutePath = path.dirname(artifact.absolutePath)
  const artifactParentRelativePath = toWorkspacePath(
    path.dirname(artifact.relativePath),
  )
  const parentRelativePath =
    artifactParentRelativePath === '.' ? '' : artifactParentRelativePath
  const artifactFileName = path.basename(artifact.relativePath)
  const revisionRootAbsolutePath = path.join(
    artifactParentAbsolutePath,
    ARTIFACT_REVISIONS_DIRECTORY,
    artifactFileName,
  )
  const revisionRootRelativePath = [
    parentRelativePath,
    ARTIFACT_REVISIONS_DIRECTORY,
    artifactFileName,
  ]
    .filter(Boolean)
    .join('/')
  const revisionsAbsolutePath = path.join(revisionRootAbsolutePath, 'revisions')
  const manifestAbsolutePath = path.join(revisionRootAbsolutePath, 'manifest.json')
  const manifestRelativePath = `${revisionRootRelativePath}/manifest.json`

  return {
    artifact,
    artifactFileName,
    revisionRootAbsolutePath,
    revisionRootRelativePath,
    revisionsAbsolutePath,
    manifestAbsolutePath,
    manifestRelativePath,
  }
}

function readManifest(manifestAbsolutePath) {
  if (!fs.existsSync(manifestAbsolutePath)) {
    return null
  }

  const manifest = JSON.parse(fs.readFileSync(manifestAbsolutePath, 'utf8'))
  if (
    !manifest ||
    typeof manifest !== 'object' ||
    manifest.version !== MANIFEST_VERSION ||
    !Array.isArray(manifest.revisions)
  ) {
    throw new Error('Artifact revision manifest is invalid.')
  }

  return manifest
}

function writeFileAtomic(absolutePath, data) {
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true })
  const tempPath = path.join(
    path.dirname(absolutePath),
    `.${path.basename(absolutePath)}.${process.pid}.${Date.now()}.tmp`,
  )
  fs.writeFileSync(tempPath, data)
  fs.renameSync(tempPath, absolutePath)
}

function writeJsonAtomic(absolutePath, value) {
  writeFileAtomic(absolutePath, `${JSON.stringify(value, null, 2)}\n`)
}

function getNextRevisionNumber(manifest) {
  if (!manifest) {
    return 0
  }

  const nextRevisionNumber = Number(manifest.nextRevisionNumber)
  if (Number.isInteger(nextRevisionNumber) && nextRevisionNumber >= 0) {
    return nextRevisionNumber
  }

  return manifest.revisions.length
}

function formatRevisionId(revisionNumber) {
  return `r${String(revisionNumber).padStart(REVISION_ID_WIDTH, '0')}`
}

function getRevisionExtension(artifactAbsolutePath, mimeType) {
  const extension = path.extname(artifactAbsolutePath).toLowerCase()
  if (extension) {
    return extension
  }

  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return '.jpg'
  }

  if (mimeType === 'image/webp') {
    return '.webp'
  }

  return '.png'
}

function buildRevisionFileRelativePath(revisionId, extension) {
  return `revisions/${revisionId}${extension}`
}

function getCurrentRevisionIndex(manifest) {
  if (!manifest) {
    return -1
  }

  return manifest.revisions.findIndex(
    (revision) => revision.id === manifest.currentRevisionId,
  )
}

function toPublicRevisionState(paths, manifest) {
  if (!manifest) {
    return {
      artifactPath: paths.artifact.relativePath,
      manifestPath: null,
      hasRevisions: false,
      revisionCount: 0,
      currentRevisionId: null,
      currentRevisionIndex: -1,
      canUndo: false,
      canRedo: false,
      revisions: [],
    }
  }

  const currentRevisionIndex = getCurrentRevisionIndex(manifest)

  return {
    artifactPath: paths.artifact.relativePath,
    manifestPath: paths.manifestRelativePath,
    hasRevisions: manifest.revisions.length > 0,
    revisionCount: manifest.revisions.length,
    currentRevisionId:
      typeof manifest.currentRevisionId === 'string'
        ? manifest.currentRevisionId
        : null,
    currentRevisionIndex,
    canUndo: currentRevisionIndex > 0,
    canRedo:
      currentRevisionIndex >= 0 &&
      currentRevisionIndex < manifest.revisions.length - 1,
    revisions: manifest.revisions.map((revision) => {
      const revisionPath = typeof revision.path === 'string' ? revision.path : null
      const maskPath = typeof revision.maskPath === 'string' ? revision.maskPath : null

      return {
        id: revision.id,
        operation: revision.operation,
        path: revisionPath,
        workspacePath: revisionPath
          ? joinWorkspaceRelativePath(paths.revisionRootRelativePath, revisionPath)
          : null,
        maskPath,
        maskWorkspacePath: maskPath
          ? joinWorkspaceRelativePath(paths.revisionRootRelativePath, maskPath)
          : null,
        parentRevisionId:
          typeof revision.parentRevisionId === 'string' ? revision.parentRevisionId : null,
        createdAt: revision.createdAt,
        prompt: typeof revision.prompt === 'string' ? revision.prompt : null,
        referencePaths: Array.isArray(revision.referencePaths)
          ? revision.referencePaths.filter(
              (referencePath) => typeof referencePath === 'string',
            )
          : [],
      }
    }),
  }
}

function createManifest(paths) {
  return {
    version: MANIFEST_VERSION,
    artifactPath: paths.artifact.relativePath,
    kind: 'image',
    currentRevisionId: null,
    nextRevisionNumber: 0,
    revisions: [],
  }
}

function appendRevision(manifest, revision) {
  return {
    ...manifest,
    currentRevisionId: revision.id,
    nextRevisionNumber: getNextRevisionNumber(manifest) + 1,
    revisions: [...manifest.revisions, revision],
  }
}

function getCurrentRevisionId(manifest) {
  if (!manifest || manifest.revisions.length === 0) {
    return null
  }

  const currentRevisionIndex = getCurrentRevisionIndex(manifest)
  if (currentRevisionIndex >= 0) {
    return manifest.revisions[currentRevisionIndex].id
  }

  return manifest.revisions[manifest.revisions.length - 1].id
}

function restoreVisibleArtifact(artifactAbsolutePath, previousBuffer) {
  if (previousBuffer) {
    writeFileAtomic(artifactAbsolutePath, previousBuffer)
    return
  }

  if (fs.existsSync(artifactAbsolutePath)) {
    fs.unlinkSync(artifactAbsolutePath)
  }
}

export function readArtifactRevisionState({ workspaceRoot, artifactPath }) {
  const paths = getRevisionPaths(workspaceRoot, artifactPath)
  const manifest = readManifest(paths.manifestAbsolutePath)
  return toPublicRevisionState(paths, manifest)
}

export function recordImageArtifactRevision({
  workspaceRoot,
  artifactPath,
  imageBuffer,
  maskBuffer,
  operation,
  prompt,
  model,
  size,
  quality,
  mimeType,
  selection,
  referencePaths,
  maskMode,
}) {
  if (!Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
    throw new Error('Cannot record an empty image revision.')
  }

  if (operation !== 'generation' && operation !== 'image_edit') {
    throw new Error('Unsupported artifact revision operation.')
  }

  const paths = getRevisionPaths(workspaceRoot, artifactPath)
  const existingManifest = readManifest(paths.manifestAbsolutePath)
  let manifest = existingManifest ?? createManifest(paths)
  const stagedFiles = []
  const extension = getRevisionExtension(paths.artifact.absolutePath, mimeType)
  const previousVisibleBuffer = fs.existsSync(paths.artifact.absolutePath)
    ? fs.readFileSync(paths.artifact.absolutePath)
    : null

  fs.mkdirSync(paths.revisionsAbsolutePath, { recursive: true })

  if (
    operation === 'image_edit' &&
    !existingManifest &&
    previousVisibleBuffer &&
    previousVisibleBuffer.length > 0
  ) {
    const importedId = formatRevisionId(0)
    const importedPath = buildRevisionFileRelativePath(importedId, extension)
    const importedAbsolutePath = path.join(paths.revisionRootAbsolutePath, importedPath)
    fs.writeFileSync(importedAbsolutePath, previousVisibleBuffer)
    stagedFiles.push(importedAbsolutePath)
    manifest = appendRevision(manifest, {
      id: importedId,
      operation: 'imported',
      path: importedPath,
      parentRevisionId: null,
      mimeType,
      bytes: previousVisibleBuffer.length,
      createdAt: new Date().toISOString(),
    })
  }

  const revisionNumber = getNextRevisionNumber(manifest)
  const revisionId = formatRevisionId(revisionNumber)
  const revisionPath = buildRevisionFileRelativePath(revisionId, extension)
  const revisionAbsolutePath = path.join(paths.revisionRootAbsolutePath, revisionPath)
  fs.writeFileSync(revisionAbsolutePath, imageBuffer)
  stagedFiles.push(revisionAbsolutePath)

  let maskPath = null
  if (operation === 'image_edit' && Buffer.isBuffer(maskBuffer) && maskBuffer.length > 0) {
    maskPath = `revisions/${revisionId}-mask.png`
    const maskAbsolutePath = path.join(paths.revisionRootAbsolutePath, maskPath)
    fs.writeFileSync(maskAbsolutePath, maskBuffer)
    stagedFiles.push(maskAbsolutePath)
  }

  const nextManifest = appendRevision(manifest, {
    id: revisionId,
    operation,
    path: revisionPath,
    parentRevisionId: getCurrentRevisionId(manifest),
    ...(maskPath ? { maskPath } : {}),
    ...(selection ? { selection } : {}),
    ...(Array.isArray(referencePaths) && referencePaths.length > 0
      ? { referencePaths }
      : {}),
    ...(maskMode ? { maskMode } : {}),
    mimeType,
    bytes: imageBuffer.length,
    prompt,
    model,
    size,
    quality,
    createdAt: new Date().toISOString(),
  })

  try {
    writeFileAtomic(paths.artifact.absolutePath, imageBuffer)
  } catch (error) {
    for (const stagedFile of stagedFiles) {
      fs.rmSync(stagedFile, { force: true })
    }
    throw error
  }

  try {
    writeJsonAtomic(paths.manifestAbsolutePath, nextManifest)
  } catch (error) {
    restoreVisibleArtifact(paths.artifact.absolutePath, previousVisibleBuffer)
    for (const stagedFile of stagedFiles) {
      fs.rmSync(stagedFile, { force: true })
    }
    throw error
  }

  return {
    path: paths.artifact.relativePath,
    absolutePath: paths.artifact.absolutePath,
    revision: {
      manifestPath: paths.manifestRelativePath,
      revisionId,
      parentRevisionId: getCurrentRevisionId(manifest),
      operation,
    },
  }
}

export function switchArtifactRevision({ workspaceRoot, artifactPath, direction }) {
  if (direction !== 'previous' && direction !== 'next') {
    throw new Error('Artifact revision direction must be previous or next.')
  }

  const paths = getRevisionPaths(workspaceRoot, artifactPath)
  const manifest = readManifest(paths.manifestAbsolutePath)
  if (!manifest || manifest.revisions.length === 0) {
    return toPublicRevisionState(paths, manifest)
  }

  const currentRevisionIndex = getCurrentRevisionIndex(manifest)
  if (currentRevisionIndex < 0) {
    throw new Error('Artifact revision manifest current revision is invalid.')
  }

  const targetRevisionIndex =
    direction === 'previous' ? currentRevisionIndex - 1 : currentRevisionIndex + 1
  if (targetRevisionIndex < 0 || targetRevisionIndex >= manifest.revisions.length) {
    return toPublicRevisionState(paths, manifest)
  }

  const targetRevision = manifest.revisions[targetRevisionIndex]
  const targetAbsolutePath = path.join(
    paths.revisionRootAbsolutePath,
    targetRevision.path,
  )
  const previousVisibleBuffer = fs.existsSync(paths.artifact.absolutePath)
    ? fs.readFileSync(paths.artifact.absolutePath)
    : null
  const targetBuffer = fs.readFileSync(targetAbsolutePath)
  const nextManifest = {
    ...manifest,
    currentRevisionId: targetRevision.id,
  }

  writeFileAtomic(paths.artifact.absolutePath, targetBuffer)
  try {
    writeJsonAtomic(paths.manifestAbsolutePath, nextManifest)
  } catch (error) {
    restoreVisibleArtifact(paths.artifact.absolutePath, previousVisibleBuffer)
    throw error
  }

  return toPublicRevisionState(paths, nextManifest)
}

export function removeArtifactRevisionStateForPath({ workspaceRoot, artifactPath }) {
  const paths = getRevisionPaths(workspaceRoot, artifactPath)
  fs.rmSync(paths.revisionRootAbsolutePath, { recursive: true, force: true })
}

export async function removeArtifactRevisionStatesUnderDirectory({
  workspaceRoot,
  directoryPath,
}) {
  const rawDirectoryPath = typeof directoryPath === 'string' ? directoryPath.trim() : ''
  if (!rawDirectoryPath) {
    throw new Error('directoryPath is required.')
  }

  const absoluteDirectoryPath = assertInsideWorkspace(workspaceRoot, rawDirectoryPath)
  if (!fs.existsSync(absoluteDirectoryPath)) {
    return { removedCount: 0 }
  }

  let removedCount = 0

  async function walk(absolutePath) {
    const entries = await fs.promises.readdir(absolutePath, { withFileTypes: true })
    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue
      }

      const childAbsolutePath = path.join(absolutePath, entry.name)
      if (entry.name === ARTIFACT_REVISIONS_DIRECTORY) {
        await fs.promises.rm(childAbsolutePath, { recursive: true, force: true })
        removedCount += 1
        continue
      }

      await walk(childAbsolutePath)
    }
  }

  await walk(absoluteDirectoryPath)
  return { removedCount }
}
