import { X } from 'lucide-react'

type WorkspaceFileDeleteButtonProps = {
  relativePath: string
  fileName: string
  onDelete: (relativePath: string) => void
  size?: 'default' | 'compact'
  className?: string
}

export function WorkspaceFileDeleteButton({
  relativePath,
  fileName,
  onDelete,
  size = 'default',
  className = '',
}: WorkspaceFileDeleteButtonProps) {
  const buttonSizeClass = size === 'compact' ? 'size-3.5' : 'size-4'
  const iconSizeClass = size === 'compact' ? 'size-2.5' : 'size-3'

  return (
    <button
      type="button"
      aria-label={`Move ${fileName} to trash`}
      title={`Move ${fileName} to trash`}
      data-file-panel-control="true"
      onPointerDown={(event) => {
        event.stopPropagation()
      }}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onDelete(relativePath)
      }}
      className={`absolute ${buttonSizeClass} grid place-items-center rounded-full bg-white/15 text-white/70 opacity-0 backdrop-blur-sm transition hover:bg-white/25 hover:text-white focus:opacity-100 focus:outline-none focus:ring-1 focus:ring-white/30 group-hover/file-tile:opacity-100 ${className}`}
    >
      <X className={iconSizeClass} strokeWidth={2.6} />
    </button>
  )
}
