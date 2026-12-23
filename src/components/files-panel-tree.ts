import {
  MARBLE_OUTPUT_DIRECTORY,
  getVisibleMarbleOutputPath,
  isDirectMarbleOutputChildPath,
  isDirectTaskOutputFilePath,
  isPathInsideAnyTaskTmpDirectory,
} from '../../shared/marble-output-paths.js'
import { isArtifactRevisionPath } from '../../shared/artifact-revision-paths.js'

export type TreeNode = {
  name: string
  path: string
  type: 'file' | 'directory'
  modifiedAt?: string
  children: TreeNode[]
}

function sortNodes(nodes: TreeNode[]) {
  nodes.sort((left, right) => {
    if (left.type === 'directory' && right.type !== 'directory') {
      return -1
    }

    if (left.type !== 'directory' && right.type === 'directory') {
      return 1
    }

    return left.name.localeCompare(right.name)
  })

  for (const node of nodes) {
    if (node.children.length > 0) {
      sortNodes(node.children)
    }
  }
}

export function buildTree(files: WorkspaceEntry[]) {
  const root: TreeNode = {
    name: '',
    path: '',
    type: 'directory',
    children: [],
  }

  for (const file of files) {
    if (
      isArtifactRevisionPath(file.relativePath) ||
      isPathInsideAnyTaskTmpDirectory(file.relativePath)
    ) {
      continue
    }

    const parts = file.relativePath.split('/').filter(Boolean)
    let cursor = root

    parts.forEach((part, index) => {
      const isLeaf = index === parts.length - 1
      const nextPath = cursor.path ? `${cursor.path}/${part}` : part
      let nextNode = cursor.children.find((child) => child.path === nextPath)

      if (!nextNode) {
        nextNode = {
          name: part,
          path: nextPath,
          type: isLeaf ? file.type : 'directory',
          modifiedAt: isLeaf ? file.modifiedAt : undefined,
          children: [],
        }
        cursor.children.push(nextNode)
      }

      if (isLeaf) {
        nextNode.type = file.type
        nextNode.modifiedAt = file.modifiedAt
      }

      cursor = nextNode
    })
  }

  sortNodes(root.children)
  return root.children
}

function formatWorkspaceTreePreviewLines(
  nodes: TreeNode[],
  depth: number,
  maxDepth: number,
  maxSiblings: number,
  lines: string[],
) {
  for (const node of nodes.slice(0, maxSiblings)) {
    const indent = '  '.repeat(depth)
    lines.push(`${indent}${node.type === 'directory' ? 'dir' : 'file'} ${node.name}`)

    if (node.type === 'directory' && depth < maxDepth) {
      formatWorkspaceTreePreviewLines(
        node.children,
        depth + 1,
        maxDepth,
        maxSiblings,
        lines,
      )
    }
  }
}

export function buildWorkspaceTreeContext(files: WorkspaceEntry[]) {
  const lines: string[] = []
  formatWorkspaceTreePreviewLines(buildTree(files), 0, 1, 8, lines)

  return {
    tree: lines.slice(0, 60).join('\n'),
    files: files
      .filter((entry) => entry.type === 'file')
      .map((entry) => ({
        fileName: entry.name,
        relativePath: entry.relativePath,
        type: 'file' as const,
        size: entry.size,
      })),
  }
}

function cloneAndSortNodes(nodes: TreeNode[]) {
  const nextNodes = [...nodes]
  sortNodes(nextNodes)
  return nextNodes
}

export function findNodeAtPath(
  nodes: TreeNode[],
  targetPath: string,
): TreeNode | null {
  for (const node of nodes) {
    if (node.path === targetPath) return node
    if (targetPath.startsWith(node.path + '/')) {
      const found = findNodeAtPath(node.children, targetPath)
      if (found) return found
    }
  }
  return null
}

export function getChildrenAtPath(tree: TreeNode[], path: string | null): TreeNode[] {
  if (!path) return tree
  const node = findNodeAtPath(tree, path)
  return node?.children ?? []
}

export function getVisibleChildrenAtPath(
  tree: TreeNode[],
  path: string | null,
): TreeNode[] {
  const children = getChildrenAtPath(tree, path)
  if (path !== MARBLE_OUTPUT_DIRECTORY) {
    return children
  }

  const flattenedChildren: TreeNode[] = []
  for (const child of children) {
    if (child.type !== 'directory' || !isDirectMarbleOutputChildPath(child.path)) {
      continue
    }

    flattenedChildren.push(
      ...child.children.filter(
        (grandchild) =>
          grandchild.type === 'file' && isDirectTaskOutputFilePath(grandchild.path),
      ),
    )
  }

  return cloneAndSortNodes(flattenedChildren)
}

export function buildVisibleBreadcrumbs(
  rootLabel: string,
  path: string | null,
): { label: string; path: string | null }[] {
  const breadcrumbs: { label: string; path: string | null }[] = [
    { label: rootLabel, path: null },
  ]
  if (!path) return breadcrumbs

  const parts = path.split('/').filter(Boolean)
  if (parts.length === 0) {
    return breadcrumbs
  }

  if (parts[0] === MARBLE_OUTPUT_DIRECTORY && parts.length >= 3) {
    breadcrumbs.push({ label: MARBLE_OUTPUT_DIRECTORY, path: MARBLE_OUTPUT_DIRECTORY })
    let accumulated = `${MARBLE_OUTPUT_DIRECTORY}/${parts[1]}`
    for (const part of parts.slice(2)) {
      accumulated = `${accumulated}/${part}`
      breadcrumbs.push({ label: part, path: accumulated })
    }
    return breadcrumbs
  }

  let accumulated = ''
  for (const part of parts) {
    accumulated = accumulated ? `${accumulated}/${part}` : part
    breadcrumbs.push({ label: part, path: accumulated })
  }
  return breadcrumbs
}

export { getVisibleMarbleOutputPath }
