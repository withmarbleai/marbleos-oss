import {
  Check,
  FolderOpen,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const WORKSPACE_ACTION_MENU_GAP_PX = 4

function getNearestClipBoundary(element: HTMLElement) {
  let current = element.parentElement

  while (current) {
    const style = window.getComputedStyle(current)
    if (/(auto|scroll|hidden|clip)/.test(style.overflowY)) {
      return current.getBoundingClientRect()
    }
    current = current.parentElement
  }

  return {
    top: 0,
    bottom: window.innerHeight,
  }
}

type WorkspacePickerRowProps = {
  item: WorkspaceListItem
  current: boolean
  selecting: boolean
  disabled: boolean
  actionBusy: boolean
  onSelect: () => void
  onRename: (displayName: string) => Promise<void>
}

export function WorkspacePickerRow({
  item,
  current,
  selecting,
  disabled,
  actionBusy,
  onSelect,
  onRename,
}: WorkspacePickerRowProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuPlacement, setMenuPlacement] = useState<'above' | 'below'>('below')
  const [editing, setEditing] = useState(false)
  const [draftName, setDraftName] = useState(item.name)
  const [renameSubmitting, setRenameSubmitting] = useState(false)
  const actionButtonRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const rowBusy = actionBusy || renameSubmitting
  const rowDisabled = disabled || rowBusy

  useEffect(() => {
    if (!editing) {
      setDraftName(item.name)
    }
  }, [editing, item.name])

  useEffect(() => {
    if (!editing) {
      return
    }

    inputRef.current?.focus()
    inputRef.current?.select()
  }, [editing])

  useLayoutEffect(() => {
    if (!menuOpen || !actionButtonRef.current || !menuRef.current) {
      return
    }

    const buttonRect = actionButtonRef.current.getBoundingClientRect()
    const menuHeight = menuRef.current.offsetHeight
    const boundaryRect = getNearestClipBoundary(actionButtonRef.current)
    const availableBelow = boundaryRect.bottom - buttonRect.bottom
    const availableAbove = buttonRect.top - boundaryRect.top
    const needsAbove =
      availableBelow < menuHeight + WORKSPACE_ACTION_MENU_GAP_PX &&
      availableAbove > availableBelow

    setMenuPlacement(needsAbove ? 'above' : 'below')
  }, [menuOpen])

  function startRename() {
    setMenuOpen(false)
    setDraftName(item.name)
    setEditing(true)
  }

  function cancelRename() {
    setDraftName(item.name)
    setEditing(false)
  }

  async function commitRename() {
    const trimmedName = draftName.trim()
    if (!trimmedName || trimmedName === item.name) {
      cancelRename()
      return
    }

    setRenameSubmitting(true)
    try {
      await onRename(trimmedName)
      setEditing(false)
    } catch {
      inputRef.current?.focus()
      inputRef.current?.select()
    } finally {
      setRenameSubmitting(false)
    }
  }

  return (
    <div
      role="option"
      aria-selected={current}
      className={`group/workspace relative flex w-full items-center rounded-lg transition ${
        current
          ? 'bg-white/10 text-[#eef3f7]'
          : 'text-[#d4dde5] hover:bg-white/8'
      } ${rowDisabled ? 'opacity-70' : ''}`}
    >
      {editing ? (
        <div className="flex min-w-0 flex-1 items-center gap-3 px-3 py-1.5">
          <FolderOpen className="size-4 shrink-0 text-[#89b2ca]" />
          <input
            ref={inputRef}
            value={draftName}
            disabled={rowBusy}
            onChange={(event) => setDraftName(event.target.value)}
            onBlur={() => void commitRename()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                event.currentTarget.blur()
                return
              }

              if (event.key === 'Escape') {
                event.preventDefault()
                cancelRename()
              }
            }}
            aria-label={`Rename workspace ${item.name}`}
            className="min-w-0 flex-1 rounded-md border border-[#7ab7e3] bg-black/40 px-2 py-1 text-[12px] font-medium text-[#eef3f7] outline-none ring-2 ring-[#3F72A8]/30 disabled:opacity-70"
          />
          {rowBusy ? (
            <LoaderCircle className="size-3.5 shrink-0 animate-spin text-[#8fc7e6]" />
          ) : null}
        </div>
      ) : (
        <button
          type="button"
          onClick={onSelect}
          disabled={rowDisabled}
          className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left disabled:cursor-default"
        >
          <FolderOpen className="size-4 shrink-0 text-[#89b2ca]" />
          <span className="min-w-0 flex-1 truncate text-[12px] font-medium">
            {item.name}
          </span>
          {selecting ? (
            <LoaderCircle className="size-3.5 shrink-0 animate-spin text-[#8fc7e6]" />
          ) : current ? (
            <Check className="size-3.5 shrink-0 text-[#8fc7e6]" />
          ) : null}
        </button>
      )}

      <div className="relative shrink-0 pr-1.5">
        <button
          ref={actionButtonRef}
          type="button"
          disabled={disabled || rowBusy || editing}
          onClick={(event) => {
            event.stopPropagation()
            setMenuOpen((open) => !open)
          }}
          className={`grid size-7 place-items-center rounded-md text-[#84919e] transition hover:bg-white/10 hover:text-[#d7e1ea] focus:opacity-100 disabled:cursor-default disabled:opacity-40 group-hover/workspace:opacity-100 ${
            menuOpen ? 'opacity-100' : 'opacity-0'
          }`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={`Workspace actions for ${item.name}`}
          title="Workspace actions"
        >
          <MoreHorizontal className="size-4" />
        </button>

        {menuOpen ? (
          <div
            ref={menuRef}
            role="menu"
            className={`absolute right-1 z-50 w-32 overflow-hidden rounded-lg border border-white/10 bg-[rgba(24,29,36,0.98)] p-1 shadow-2xl shadow-black/35 backdrop-blur-xl ${
              menuPlacement === 'above'
                ? 'bottom-[calc(100%+4px)]'
                : 'top-[calc(100%+4px)]'
            }`}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                startRename()
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[12px] text-[#dce5ed] transition hover:bg-white/8"
            >
              <Pencil className="size-3.5 shrink-0" />
              <span className="min-w-0 flex-1">Rename</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
