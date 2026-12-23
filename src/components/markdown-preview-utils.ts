import { isValidElement, type ReactNode } from 'react'

import {
  buildWorkspaceAssetBaseHref,
  decodeWorkspaceAssetUrl,
  WORKSPACE_ASSET_PROTOCOL,
} from '../../shared/workspace-assets.js'

export { WORKSPACE_ASSET_PROTOCOL }

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/
const FRONTMATTER_MARP_RE = /\bmarp\s*:\s*true\b/i
const FRONTMATTER_DIRECTIVE_RE =
  /\b(?:theme|paginate|header|footer|class|backgroundColor|backgroundImage|size|math)\s*:/i
const DIRECTIVE_COMMENT_RE =
  /<!--\s*_?(?:theme|paginate|header|footer|class|backgroundColor|backgroundImage|size|math|style)\s*:/i
const COMMENT_MARP_RE = /<!--\s*marp\s*:\s*true\s*-->/i
const SLIDE_SEPARATOR_RE = /^(?:---|\*\*\*|___)\s*$/gm

export function stripFrontmatter(content: string) {
  return content.replace(FRONTMATTER_RE, '')
}

export function isExternalHref(href: string) {
  return /^(https?:|mailto:|tel:)/i.test(href)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function getMarkdownAnchorHref(href: unknown, node: unknown) {
  if (typeof href === 'string') {
    return href.trim()
  }

  if (!isRecord(node) || !isRecord(node.properties)) {
    return ''
  }

  const nodeHref = node.properties.href
  return typeof nodeHref === 'string' ? nodeHref.trim() : ''
}

export function getReactNodeText(value: ReactNode): string {
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value)
  }

  if (Array.isArray(value)) {
    return value.map(getReactNodeText).join('')
  }

  if (isValidElement<{ children?: ReactNode }>(value)) {
    return getReactNodeText(value.props.children)
  }

  return ''
}

function normalizeFilesystemPath(path: string) {
  return path.replace(/\\/g, '/').replace(/\/+$/, '')
}

function isAbsoluteFilesystemPath(path: string) {
  return /^\/(?!\/)/.test(path) || /^[A-Za-z]:[\\/]/.test(path)
}

function getFileUrlPath(href: string) {
  try {
    const parsed = new URL(href)
    if (parsed.protocol !== 'file:') {
      return null
    }

    const decodedPath = decodeURIComponent(parsed.pathname)
    if (/^\/[A-Za-z]:[\\/]/.test(decodedPath)) {
      return decodedPath.slice(1)
    }

    if (parsed.hostname) {
      return `//${parsed.hostname}${decodedPath}`
    }

    return decodedPath
  } catch {
    return null
  }
}

function getHrefPath(href: string) {
  const trimmed = href.trim()
  const fileUrlPath = /^file:/i.test(trimmed) ? getFileUrlPath(trimmed) : null
  if (fileUrlPath) {
    return fileUrlPath
  }

  return trimmed.split('#')[0]?.split('?')[0]?.trim() ?? ''
}

const FILE_POSITION_SUFFIX_RE = /:(\d+)(?::(\d+))?$/
const WORKSPACE_PATH_TEXT_RE =
  /^(?:\.\/)?(?:[^<>:"|?*\r\n]+\/)*[^<>:"|?*\r\n]+\.(?:cjs|css|csv|doc|docx|gif|htm|html|jpeg|jpg|js|json|jsx|markdown|md|mjs|pdf|png|ppt|pptx|svg|ts|tsx|tsv|txt|webp|xls|xlsx|xml)$/i

function stripFilePositionSuffix(path: string) {
  const suffixMatch = path.match(FILE_POSITION_SUFFIX_RE)
  if (!suffixMatch) {
    return path
  }

  const strippedPath = path.slice(0, -suffixMatch[0].length)
  if (!strippedPath || /^[A-Za-z]$/.test(strippedPath)) {
    return path
  }

  return strippedPath
}

export function inferWorkspaceHrefFromText(text: string) {
  const trimmed = text
    .trim()
    .replace(/^[`"'([]+/, '')
    .replace(/[.,;:!?`"')\]]+$/, '')

  if (
    !trimmed ||
    trimmed.includes('\n') ||
    /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('//')
  ) {
    return ''
  }

  if (isAbsoluteFilesystemPath(trimmed) || WORKSPACE_PATH_TEXT_RE.test(trimmed)) {
    return trimmed
  }

  return ''
}

function decodePathLikeValue(path: string) {
  try {
    return decodeURI(path)
  } catch {
    return path
  }
}

export function normalizeWorkspacePath(path: string) {
  const parts = path.split('/')
  const normalized: string[] = []

  for (const part of parts) {
    if (!part || part === '.') {
      continue
    }

    if (part === '..') {
      if (normalized.length === 0) {
        return null
      }

      normalized.pop()
      continue
    }

    normalized.push(part)
  }

  return normalized.join('/')
}

function normalizeArtifactLinkCandidate(value: string) {
  const unwrapped = value.trim().replace(/^<(.+)>$/, '$1').trim()
  if (
    !unwrapped ||
    unwrapped.startsWith('#') ||
    unwrapped.startsWith('//') ||
    isExternalHref(unwrapped)
  ) {
    return ''
  }

  const pathOnly = getHrefPath(unwrapped)
  if (!pathOnly) {
    return ''
  }

  const normalizedPath = stripFilePositionSuffix(
    decodePathLikeValue(pathOnly).replace(/\\/g, '/'),
  )
  const rootlessPath = normalizedPath.replace(/^\/+/, '').replace(/^\.\//, '')

  return normalizeWorkspacePath(rootlessPath) ?? ''
}

function normalizeArtifactRelativePath(value: string) {
  const normalizedPath = normalizeArtifactLinkCandidate(value)
  if (!normalizedPath || /^[a-z][a-z0-9+.-]*:/i.test(normalizedPath)) {
    return ''
  }

  return normalizedPath
}

function getPathFileName(value: string) {
  return value.split('/').filter(Boolean).at(-1) ?? ''
}

function findSingleArtifactByPredicate(
  artifactPaths: string[],
  predicate: (artifactPath: string) => boolean,
) {
  const matches = artifactPaths.filter(predicate)
  return matches.length === 1 ? matches[0] : null
}

export function resolveWorkspaceArtifactHref(
  href: string,
  text: string,
  artifactRelativePaths: string[],
) {
  const artifactPaths = Array.from(
    new Set(
      artifactRelativePaths
        .map(normalizeArtifactRelativePath)
        .filter(Boolean),
    ),
  )

  if (artifactPaths.length === 0) {
    return null
  }

  const candidates = Array.from(
    new Set([href, text].map(normalizeArtifactLinkCandidate).filter(Boolean)),
  )

  for (const candidate of candidates) {
    const exactMatch = artifactPaths.find((artifactPath) => candidate === artifactPath)
    if (exactMatch) {
      return exactMatch
    }

    const absoluteSuffixMatch = artifactPaths.find((artifactPath) =>
      candidate.endsWith(`/${artifactPath}`),
    )
    if (absoluteSuffixMatch) {
      return absoluteSuffixMatch
    }

    if (candidate.includes('/')) {
      const relativeSuffixMatch = findSingleArtifactByPredicate(
        artifactPaths,
        (artifactPath) => artifactPath.endsWith(`/${candidate}`),
      )
      if (relativeSuffixMatch) {
        return relativeSuffixMatch
      }
      continue
    }

    const fileNameMatch = findSingleArtifactByPredicate(
      artifactPaths,
      (artifactPath) => getPathFileName(artifactPath) === candidate,
    )
    if (fileNameMatch) {
      return fileNameMatch
    }
  }

  return null
}

export function resolveAssistantWorkspaceHref(
  href: string,
  text: string,
  artifactRelativePaths: string[],
  workspaceRoot?: string | null,
) {
  if (!href || href.startsWith('#') || href.startsWith('//') || isExternalHref(href)) {
    return null
  }

  const artifactTarget = resolveWorkspaceArtifactHref(href, text, artifactRelativePaths)
  if (artifactTarget !== null) {
    return artifactTarget
  }

  return resolveWorkspaceRootHref(href, workspaceRoot)
}

export function resolveWorkspaceRootHref(href: string, workspaceRoot?: string | null) {
  if (!href || href.startsWith('#') || href.startsWith('//') || isExternalHref(href)) {
    return null
  }

  const pathOnly = getHrefPath(href)
  if (!pathOnly) {
    return null
  }

  const normalizedPath = stripFilePositionSuffix(
    decodePathLikeValue(pathOnly).replace(/\\/g, '/'),
  )

  if (isAbsoluteFilesystemPath(normalizedPath)) {
    const normalizedRoot = workspaceRoot ? normalizeFilesystemPath(workspaceRoot) : ''
    if (!normalizedRoot) {
      return null
    }

    const normalizedAbsolutePath = normalizeFilesystemPath(normalizedPath)
    if (normalizedAbsolutePath === normalizedRoot) {
      return ''
    }

    const workspacePrefix = `${normalizedRoot}/`
    if (!normalizedAbsolutePath.startsWith(workspacePrefix)) {
      return null
    }

    return normalizeWorkspacePath(normalizedAbsolutePath.slice(workspacePrefix.length))
  }

  const rootRelativePath = normalizedPath.startsWith('/')
    ? normalizedPath.slice(1)
    : normalizedPath.replace(/^\.\//, '')

  return normalizeWorkspacePath(rootRelativePath)
}

export function resolveWorkspaceHref(
  currentFilePath: string,
  href: string,
  workspaceRoot?: string | null,
) {
  const rootTarget = resolveWorkspaceRootHref(href, workspaceRoot)
  if (rootTarget !== null && (href.trim().startsWith('/') || isAbsoluteFilesystemPath(href.trim()))) {
    return rootTarget
  }

  if (!href || href.startsWith('#') || href.startsWith('//') || isExternalHref(href)) {
    return null
  }

  const pathOnly = getHrefPath(href)
  if (!pathOnly) {
    return null
  }

  const baseSegments = currentFilePath.split('/').slice(0, -1)
  const normalizedPath = stripFilePositionSuffix(
    decodePathLikeValue(pathOnly).replace(/\\/g, '/'),
  )
  const nextPath = normalizedPath.startsWith('/')
    ? normalizedPath.slice(1)
    : [...baseSegments, ...normalizedPath.split('/')].join('/')

  return normalizeWorkspacePath(nextPath)
}

export function isMarkdownFilePath(path: string) {
  return /\.(md|markdown|mkd)$/i.test(path)
}

function getFrontmatter(content: string) {
  return content.match(FRONTMATTER_RE)?.[1] ?? ''
}

function countSlideSeparators(content: string) {
  return [...content.matchAll(SLIDE_SEPARATOR_RE)].length
}

export function isLikelyMarpDeck(content: string) {
  const frontmatter = getFrontmatter(content)

  if (FRONTMATTER_MARP_RE.test(frontmatter) || COMMENT_MARP_RE.test(content)) {
    return true
  }

  const hasDirectiveComment = DIRECTIVE_COMMENT_RE.test(content)
  const hasDirectiveFrontmatter =
    frontmatter.length > 0 && FRONTMATTER_DIRECTIVE_RE.test(frontmatter)

  if (!hasDirectiveComment && !hasDirectiveFrontmatter) {
    return false
  }

  return countSlideSeparators(content) > 0
}

export function getWorkspaceAssetBaseHref(currentFilePath: string) {
  return buildWorkspaceAssetBaseHref(currentFilePath)
}

export function workspaceAssetUrlToPath(rawUrl: string) {
  return decodeWorkspaceAssetUrl(rawUrl)
}
