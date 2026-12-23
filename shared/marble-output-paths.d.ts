export const MARBLE_OUTPUT_DIRECTORY: 'marble-output'
export const TASK_OUTPUT_TMP_DIRECTORY: '.tmp'

export function normalizeTaskOutputFolderName(value: unknown): string

export function buildTaskOutputFolderName(input?: {
  outputFolderName?: unknown
  label?: unknown
  prompt?: unknown
  id?: unknown
}): string

export function buildTaskOutputDirectoryRelativePath(input?: {
  outputFolderName?: unknown
  label?: unknown
  prompt?: unknown
  id?: unknown
}): string

export function normalizeTaskOutputDirectoryRelativePath(value: unknown): string

export function getWorkspacePathParent(relativePath: unknown): string

export function isDirectMarbleOutputChildPath(relativePath: unknown): boolean

export function isDirectTaskOutputFilePath(relativePath: unknown): boolean

export function isTaskOutputNestedPath(relativePath: unknown): boolean

export function isPathInsideTaskOutputDirectory(
  relativePath: unknown,
  outputDirectoryRelativePath: unknown,
): boolean

export function buildTaskTmpDirectoryRelativePath(
  outputDirectoryRelativePath: unknown,
): string

export function isPathInsideTaskTmpDirectory(
  relativePath: unknown,
  outputDirectoryRelativePath: unknown,
): boolean

export function isPathInsideAnyTaskTmpDirectory(relativePath: unknown): boolean

export function getVisibleMarbleOutputPath(relativePath: unknown): string
