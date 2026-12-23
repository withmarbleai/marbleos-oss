export const CLASSIC_TASK_STORAGE_UNAVAILABLE_MESSAGE =
  'Marble could not open saved task storage. Classic task controls are disabled to protect your task history. Restart Marble and try again.'

export type ClassicTaskStorageRuntimeState = {
  workspaceRoot: string | null
  status: 'idle' | 'loading' | 'ready' | 'error'
  errorMessage: string
}

type LoadTalkModeState = (
  input: LoadTalkModeStateInput,
) => Promise<LoadTalkModeStateResult>

export async function loadClassicTaskRunsFromSqlite(
  workspaceRoot: string,
  loadTalkModeState: LoadTalkModeState,
) {
  const result = await loadTalkModeState({ workspaceRoot })
  return result.state?.runs ?? []
}

export function isClassicTaskStorageReady(
  runtime: ClassicTaskStorageRuntimeState,
  workspaceRoot: string | null,
) {
  return Boolean(
    workspaceRoot &&
      runtime.workspaceRoot === workspaceRoot &&
      runtime.status === 'ready',
  )
}
