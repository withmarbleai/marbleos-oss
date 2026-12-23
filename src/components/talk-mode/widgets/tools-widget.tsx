import {
  ChevronDown,
  GripHorizontal,
  LoaderCircle,
  Settings2,
} from 'lucide-react'
import {
  useCallback,
  useMemo,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type { ToolGroup } from '../../apps-panel-model'
import { getWorkflowToolbarFallbackDescription } from '../../workflow-toolbar-tooltips'
import { MARBLE_TALK_TOOL_DRAG_MIME } from '../../../lib/talk-mode-tool-drag'
import { TALK_TOOL_WIDGET_COLLAPSED_COUNT } from './tools-widget-layout'
import {
  getTalkToolIconUrl,
  TALK_TOOL_BUTTON_BASE_CLASS_NAME,
  TALK_TOOL_BUTTON_IDLE_CLASS_NAME,
  TALK_TOOL_ICON_CLASS_NAME,
} from './tool-inventory-model'
import { getTalkToolShortcutLabel } from './tools-widget-shortcuts'
import { TalkToolTooltip } from './tool-tooltip'

type TalkToolTooltipState = {
  groupId?: string
  anchorElement: HTMLElement
  placement?: 'left' | 'top'
}

const TALK_TOOL_WIDGET_HEADER_BUTTON_CLASS_NAME =
  'grid size-7 place-items-center rounded-full text-[color:var(--talk-widget-control-text)] transition hover:bg-[color:var(--talk-widget-header-control-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]'

export function TalkToolWidget({
  tools,
  checkingToolIds,
  unavailableToolIds,
  expanded,
  selectedToolIds,
  shortcutHintsVisible,
  disabled,
  dragging,
  onToggleExpanded,
  onToolClick,
  onEditTools,
  onPointerDown,
  onPointerPresenceChange,
}: {
  tools: ToolGroup[]
  checkingToolIds: Set<string>
  unavailableToolIds: Set<string>
  expanded: boolean
  selectedToolIds: Set<string>
  shortcutHintsVisible: boolean
  disabled: boolean
  dragging: boolean
  onToggleExpanded: () => void
  onToolClick: (tool: ToolGroup) => void
  onEditTools: () => void
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void
  onPointerPresenceChange: (inside: boolean) => void
}) {
  const visibleTools = expanded
    ? tools
    : tools.slice(0, TALK_TOOL_WIDGET_COLLAPSED_COUNT)
  const [activeTooltip, setActiveTooltip] = useState<TalkToolTooltipState | null>(null)

  const showToolTooltip = useCallback((groupId: string, element: HTMLElement) => {
    setActiveTooltip({
      groupId,
      anchorElement: element,
    })
  }, [])
  const hideToolTooltip = useCallback(() => {
    setActiveTooltip(null)
  }, [])
  const activeTooltipContent = useMemo(() => {
    if (!activeTooltip) {
      return null
    }

    if (!activeTooltip.groupId) {
      return {
        title: 'Customize tools',
        shortcut: 'tab',
        anchorElement: activeTooltip.anchorElement,
        placement: activeTooltip.placement,
        compact: true,
      }
    }

    const group = tools.find((candidate) => candidate.id === activeTooltip.groupId)
    if (!group) {
      return null
    }

    const connectionDescription = checkingToolIds.has(group.id)
      ? 'Checking connection'
      : unavailableToolIds.has(group.id)
        ? 'Unavailable right now'
        : null

    return {
      title: group.name,
      description:
        connectionDescription ?? getWorkflowToolbarFallbackDescription(group),
      anchorElement: activeTooltip.anchorElement,
    }
  }, [activeTooltip, checkingToolIds, tools, unavailableToolIds])

  return (
    <>
      <section
        className={`w-full overflow-hidden rounded-[26px] border border-[color:var(--talk-widget-border)] bg-[color:var(--talk-widget-background)] shadow-[0_18px_48px_var(--talk-foreground-shadow)] backdrop-blur-2xl transition ${
          dragging ? 'brightness-[1.06]' : ''
        }`}
        data-testid="talk-tool-widget"
        onPointerEnter={() => onPointerPresenceChange(true)}
        onPointerLeave={() => onPointerPresenceChange(false)}
      >
        <div
          className={`flex h-11 touch-none items-center justify-between gap-2 border-b border-[color:var(--talk-foreground-inner-border)] px-3.5 ${
            dragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          onPointerDown={onPointerDown}
        >
          <div className="flex min-w-0 items-center gap-2">
            <GripHorizontal className="size-3.5 shrink-0 text-[color:var(--talk-widget-control-text)]" />
            <p className="truncate text-[11px] font-semibold uppercase tracking-[0.2em] text-[color:var(--talk-widget-heading-text)]">
              Tools
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              data-focus-composer-on-type="true"
              onPointerDown={(event) => event.stopPropagation()}
              onPointerEnter={(event) =>
                setActiveTooltip({
                  anchorElement: event.currentTarget,
                  placement: 'top',
                })
              }
              onPointerLeave={hideToolTooltip}
              onFocus={(event) =>
                setActiveTooltip({
                  anchorElement: event.currentTarget,
                  placement: 'top',
                })
              }
              onBlur={hideToolTooltip}
              onClick={() => {
                hideToolTooltip()
                onEditTools()
              }}
              className={TALK_TOOL_WIDGET_HEADER_BUTTON_CLASS_NAME}
              aria-label="Customize tools"
              data-testid="talk-tool-widget-edit"
            >
              <Settings2 className="size-3.5" />
            </button>
            <button
              type="button"
              data-focus-composer-on-type="true"
              disabled={shortcutHintsVisible}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={onToggleExpanded}
              className={`${TALK_TOOL_WIDGET_HEADER_BUTTON_CLASS_NAME} disabled:pointer-events-none disabled:opacity-45`}
              aria-label={expanded ? 'Show fewer tools' : 'Show all tools'}
              title={expanded ? 'Show fewer tools' : 'Show all tools'}
            >
              <ChevronDown
                className={`size-4 transition-transform ${expanded ? 'rotate-180' : ''}`}
              />
            </button>
          </div>
        </div>
        <div className="grid min-h-[76px] grid-cols-3 content-start gap-2.5 px-3.5 py-3.5">
          {visibleTools.map((tool, index) => {
            const selected = selectedToolIds.has(tool.id)
            const iconUrl = getTalkToolIconUrl(tool.iconUrl)
            const checkingConnection = checkingToolIds.has(tool.id)
            const connectionUnavailable = unavailableToolIds.has(tool.id)
            const connectionPending = checkingConnection || connectionUnavailable
            const toolDisabled = disabled || connectionPending
            const shortcutLabel = connectionPending
              ? null
              : getTalkToolShortcutLabel(index)

            return (
              <button
                key={tool.id}
                type="button"
                draggable={!toolDisabled}
                disabled={toolDisabled}
                onDragStart={(event) => {
                  hideToolTooltip()
                  event.dataTransfer.effectAllowed = 'copy'
                  event.dataTransfer.setData(
                    MARBLE_TALK_TOOL_DRAG_MIME,
                    JSON.stringify({
                      toolId: tool.id,
                      name: tool.name,
                    }),
                  )
                  event.dataTransfer.setData('text/plain', tool.name)
                }}
                onDragEnd={hideToolTooltip}
                onPointerEnter={(event) =>
                  showToolTooltip(tool.id, event.currentTarget)
                }
                onPointerLeave={hideToolTooltip}
                onFocus={(event) => showToolTooltip(tool.id, event.currentTarget)}
                onBlur={hideToolTooltip}
                onClick={() => {
                  hideToolTooltip()
                  onToolClick(tool)
                }}
                className={`relative ${TALK_TOOL_BUTTON_BASE_CLASS_NAME} ${
                  selected
                    ? 'border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-soft)] shadow-[0_0_18px_var(--talk-accent-shadow)]'
                    : TALK_TOOL_BUTTON_IDLE_CLASS_NAME
                } ${
                  disabled
                    ? 'opacity-45'
                    : connectionPending
                      ? 'cursor-wait opacity-70'
                      : ''
                }`}
                aria-label={
                  checkingConnection
                    ? `${tool.name}, checking connection`
                    : connectionUnavailable
                      ? `${tool.name}, unavailable right now`
                      : tool.name
                }
                aria-keyshortcuts={
                  shortcutLabel ? `Meta+${shortcutLabel}` : undefined
                }
                title={tool.name}
                data-testid="talk-tool-widget-tool"
                data-tool-id={tool.id}
              >
                {shortcutHintsVisible && shortcutLabel ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1 top-1 min-w-3 rounded-[5px] bg-[color:var(--talk-widget-heading-text)] px-0.5 text-center text-[9px] font-bold leading-3 text-[color:var(--talk-tool-button-background)] shadow-sm"
                  >
                    {shortcutLabel}
                  </span>
                ) : null}
                <img
                  src={iconUrl}
                  alt=""
                  className={TALK_TOOL_ICON_CLASS_NAME}
                  draggable={false}
                />
                {checkingConnection ? (
                  <LoaderCircle className="absolute -bottom-0.5 -right-0.5 size-3.5 animate-spin rounded-full bg-[color:var(--talk-widget-background)] p-0.5 text-[color:var(--talk-widget-control-text)]" />
                ) : null}
              </button>
            )
          })}
        </div>
      </section>
      {activeTooltipContent ? (
        <TalkToolTooltip {...activeTooltipContent} />
      ) : null}
    </>
  )
}
