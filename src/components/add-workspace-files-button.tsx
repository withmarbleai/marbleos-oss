import { LoaderCircle, Plus } from 'lucide-react'

type AddWorkspaceFilesButtonProps = {
  busy?: boolean
  label?: string
  size?: 'compact' | 'regular'
  onClick: () => void
}

export function AddWorkspaceFilesButton({
  busy = false,
  label = 'Add files',
  size = 'regular',
  onClick,
}: AddWorkspaceFilesButtonProps) {
  const isCompact = size === 'compact'

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-file-panel-control="true"
      onClick={onClick}
      disabled={busy}
      className={`flex shrink-0 flex-col items-center justify-center gap-1.5 rounded-xl border border-dotted border-[#7aacca]/45 bg-[rgba(122,172,202,0.04)] text-[#9ec4d6] transition hover:border-[#7aacca]/75 hover:bg-[rgba(122,172,202,0.1)] hover:text-[#d6eef8] disabled:cursor-default disabled:opacity-60 ${
        isCompact ? 'w-[88px] p-1.5' : 'w-[100px] p-2'
      }`}
    >
      <span
        className={`grid place-items-center ${
          isCompact ? 'size-8' : 'size-9'
        }`}
      >
        {busy ? (
          <LoaderCircle
            className={`${isCompact ? 'size-4' : 'size-5'} animate-spin`}
            strokeWidth={1.75}
          />
        ) : (
          <Plus className={isCompact ? 'size-4' : 'size-5'} strokeWidth={1.75} />
        )}
      </span>
      <span
        className={`line-clamp-2 w-full break-words text-center leading-tight ${
          isCompact ? 'text-[10px]' : 'text-[11px]'
        }`}
      >
        {label}
      </span>
    </button>
  )
}
