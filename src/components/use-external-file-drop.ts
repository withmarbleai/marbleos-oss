import { type DragEvent, useCallback, useState } from 'react'

export function dataTransferHasFiles(dataTransfer: DataTransfer) {
  return dataTransfer.types.includes('Files')
}

export function extractDroppedFilePaths(fileList: FileList) {
  return Array.from(fileList)
    .map((file) => {
      const fileWithPath = file as File & { path?: string }
      const resolvedPath = window.marble.getPathForFile(file)
      if (resolvedPath.trim()) {
        return resolvedPath.trim()
      }

      return typeof fileWithPath.path === 'string' ? fileWithPath.path.trim() : ''
    })
    .filter(Boolean)
}

export function useExternalFileDrop(onDropFiles: (paths: string[]) => void) {
  const [dragActive, setDragActive] = useState(false)

  const onDragEnter = useCallback((event: DragEvent<HTMLElement>) => {
    if (!dataTransferHasFiles(event.dataTransfer)) {
      return
    }

    event.preventDefault()
    setDragActive(true)
  }, [])

  const onDragOver = useCallback((event: DragEvent<HTMLElement>) => {
    if (!dataTransferHasFiles(event.dataTransfer)) {
      return
    }

    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    setDragActive(true)
  }, [])

  const onDragLeave = useCallback((event: DragEvent<HTMLElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return
    }

    setDragActive(false)
  }, [])

  const onDrop = useCallback(
    (event: DragEvent<HTMLElement>) => {
      if (!dataTransferHasFiles(event.dataTransfer)) {
        return
      }

      event.preventDefault()
      setDragActive(false)

      const paths = extractDroppedFilePaths(event.dataTransfer.files)
      if (paths.length > 0) {
        onDropFiles(paths)
      }
    },
    [onDropFiles],
  )

  return {
    dragActive,
    dropTargetProps: {
      onDragEnter,
      onDragOver,
      onDragLeave,
      onDrop,
    },
  }
}
