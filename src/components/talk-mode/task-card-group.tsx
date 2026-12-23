import { FolderOpen } from 'lucide-react'
import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'
import { WorkspaceFileIcon } from '../workspace-file-icon'
import { TalkTaskToolIcons } from './task-panel'
import {
  TALK_TASK_GROUP_HEIGHT_PX,
  TALK_TASK_GROUP_WIDTH_PX,
  type TalkTaskCardGroup,
  type TalkTaskCardGroupItem,
} from './task-card-group-model'
import { TALK_CARD_FOREGROUND_STYLE } from './theme'

function TalkTaskCardMiniature({
  item,
  onPointerDown,
  onClick,
}: {
  item: TalkTaskCardGroupItem
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void
  onClick: (event?: ReactMouseEvent<HTMLDivElement>) => void
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      data-talk-task-group-card="true"
      aria-label={`Open ${item.label}`}
      onPointerDown={onPointerDown}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onClick()
        }
      }}
      style={TALK_CARD_FOREGROUND_STYLE}
      className="relative flex h-20 shrink-0 touch-none flex-col overflow-hidden rounded-[14px] border border-[color:var(--talk-active-card-border)] bg-[color:var(--talk-active-card-background)] px-3 py-2 text-left shadow-[0_8px_20px_rgba(0,0,0,0.2)] outline-none transition hover:-translate-y-0.5 hover:border-[color:var(--talk-accent-border)] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
    >
      <p className="line-clamp-2 min-w-0 text-[14px] font-semibold leading-[18px] text-[color:var(--talk-foreground-text)]">
        {item.label}
      </p>
      <div className="mt-auto flex min-w-0 items-center gap-1 pt-1">
        <TalkTaskToolIcons
          tools={item.tools}
          className="min-w-0"
          compact
          limit={3}
        />
        {item.latestAttachmentPath ? (
          <div className="ml-auto grid size-[18px] shrink-0 place-items-center rounded border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)]">
            <WorkspaceFileIcon
              path={item.latestAttachmentPath}
              className="size-3.5"
              fallbackIconClassName="text-[color:var(--talk-foreground-text-muted)]"
            />
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function TalkTaskCardGroupView({
  group,
  items,
  position,
  dragging,
  dropTarget,
  draggedCardId,
  onPointerDown,
  onCardPointerDown,
  onCardClick,
}: {
  group: TalkTaskCardGroup
  items: TalkTaskCardGroupItem[]
  position: { x: number; y: number }
  dragging: boolean
  dropTarget: boolean
  draggedCardId: string | null
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void
  onCardPointerDown: (
    event: ReactPointerEvent<HTMLDivElement>,
    cardId: string,
  ) => void
  onCardClick: (
    cardId: string,
    event?: ReactMouseEvent<HTMLDivElement>,
  ) => void
}) {
  return (
    <div
      role="group"
      data-talk-task-card-group="true"
      aria-label={`${group.label} task group`}
      onPointerDown={onPointerDown}
      className={`no-drag-region absolute z-[21] flex touch-none flex-col transition-[filter,transform] ${
        dragging ? 'cursor-grabbing' : 'cursor-grab'
      } ${dropTarget ? 'scale-[1.04] brightness-110' : ''}`}
      style={{
        left: position.x,
        top: position.y,
        width: TALK_TASK_GROUP_WIDTH_PX,
        height: TALK_TASK_GROUP_HEIGHT_PX,
        transitionDuration: dragging ? '0ms' : '240ms',
      }}
    >
      <div
        className={`relative flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto rounded-[30px] border p-3 shadow-[0_20px_50px_var(--talk-foreground-shadow)] backdrop-blur-2xl transition [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          dropTarget
            ? 'border-[color:var(--talk-accent-ring)] shadow-[0_0_28px_var(--talk-accent-glow),0_20px_50px_var(--talk-foreground-shadow)]'
            : 'border-[color:var(--talk-widget-border)] bg-[color:var(--talk-widget-background)]'
        }`}
        style={
          dropTarget
            ? {
                backgroundColor:
                  'color-mix(in oklab, var(--talk-widget-background) 82%, var(--talk-accent) 18%)',
              }
            : undefined
        }
      >
        {items.flatMap((item) =>
          item.cardId === draggedCardId
            ? []
            : [
                <TalkTaskCardMiniature
                  key={item.cardId}
                  item={item}
                  onPointerDown={(event) =>
                    onCardPointerDown(event, item.cardId)
                  }
                  onClick={(event) => onCardClick(item.cardId, event)}
                />,
              ],
        )}
      </div>
      <div className="flex h-9 items-center justify-center gap-1.5 px-3 text-[13px] font-semibold text-[#dce6ed]">
        <FolderOpen className="size-3.5 text-[#b9cad5]" />
        <span className="truncate">{group.label}</span>
      </div>
    </div>
  )
}
