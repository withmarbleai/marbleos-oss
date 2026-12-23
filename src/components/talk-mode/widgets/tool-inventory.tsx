import { Minus, Plus, X } from 'lucide-react'
import {
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'
import type { ToolGroup } from '../../apps-panel-model'
import {
  MARBLE_TALK_TOOL_DRAG_MIME,
  parseDroppedTalkToolId,
} from '../../../lib/talk-mode-tool-drag'
import { ModalLayer } from '../../modal-layer'
import {
  getTalkToolIconUrl,
  TALK_TOOL_BUTTON_BASE_CLASS_NAME,
  TALK_TOOL_BUTTON_IDLE_CLASS_NAME,
  TALK_TOOL_ICON_CLASS_NAME,
} from './tool-inventory-model'
import { TalkToolTooltip } from './tool-tooltip'
import { TALK_TOOL_WIDGET_WIDTH_PX } from './tools-widget-layout'

type ToolInventoryDropZone = 'inventory' | 'pinned'

type ToolInventoryTooltipState = {
  title: string
  description: string
  anchorElement: HTMLElement
  placement: 'left' | 'right'
}

export type TalkToolInventoryOriginRect = {
  top: number
  left: number
  height: number
}

const TALK_TOOL_INVENTORY_TRANSITION_MS = 260
const TALK_TOOL_INVENTORY_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'

function startToolDrag(
  event: ReactDragEvent<HTMLElement>,
  tool: ToolGroup,
) {
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData(
    MARBLE_TALK_TOOL_DRAG_MIME,
    JSON.stringify({
      toolId: tool.id,
      name: tool.name,
    }),
  )
  event.dataTransfer.setData('text/plain', tool.name)
}

function InventoryToolButton({
  tool,
  action,
  onAction,
  onShowTooltip,
  onHideTooltip,
  onDragEnd,
}: {
  tool: ToolGroup
  action: 'pin' | 'unpin'
  onAction: (element: HTMLButtonElement) => void
  onShowTooltip: (element: HTMLElement) => void
  onHideTooltip: () => void
  onDragEnd: () => void
}) {
  return (
    <button
      type="button"
      draggable
      onDragStart={(event) => {
        onHideTooltip()
        startToolDrag(event, tool)
      }}
      onDragEnd={onDragEnd}
      onPointerEnter={(event) => onShowTooltip(event.currentTarget)}
      onPointerLeave={onHideTooltip}
      onFocus={(event) => onShowTooltip(event.currentTarget)}
      onBlur={onHideTooltip}
      onClick={(event) => {
        onHideTooltip()
        onAction(event.currentTarget)
      }}
      className={`${TALK_TOOL_BUTTON_BASE_CLASS_NAME} ${TALK_TOOL_BUTTON_IDLE_CLASS_NAME} group relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-border)]`}
      aria-label={`${action === 'pin' ? 'Pin' : 'Unpin'} ${tool.name}`}
      data-testid={`talk-tool-inventory-${action}`}
      data-tool-id={tool.id}
    >
      <img
        src={getTalkToolIconUrl(tool.iconUrl)}
        alt=""
        className={TALK_TOOL_ICON_CLASS_NAME}
        draggable={false}
      />
      {action === 'unpin' ? (
        <span className="pointer-events-none absolute -left-1 -top-1 grid size-[18px] place-items-center rounded-full bg-[color:var(--talk-tool-action-badge-background)] text-[color:var(--talk-tool-action-badge-text)] shadow-sm">
          <Minus className="size-3 stroke-[3]" />
        </span>
      ) : (
        <span className="pointer-events-none absolute -left-1 -top-1 grid size-[18px] place-items-center rounded-full bg-[color:var(--talk-tool-action-badge-background)] text-[color:var(--talk-tool-action-badge-text)] opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <Plus className="size-3 stroke-[3]" />
        </span>
      )}
    </button>
  )
}

export function TalkToolInventory({
  open,
  originRect,
  inventoryTools,
  providerKeys,
  onOpenSettings,
  pinnedTools,
  browseToolsOpen,
  customMcpOpen,
  browseToolsContent,
  onPinTool,
  onUnpinTool,
  onConnectMore,
  onDismiss,
  onExitComplete,
}: {
  open: boolean
  originRect: TalkToolInventoryOriginRect | null
  inventoryTools: ToolGroup[]
  providerKeys: BootstrapPayload['providerKeys']
  onOpenSettings: () => void
  pinnedTools: ToolGroup[]
  browseToolsOpen: boolean
  customMcpOpen: boolean
  browseToolsContent: ReactNode
  onPinTool: (toolId: string) => void
  onUnpinTool: (toolId: string) => void
  onConnectMore: () => void
  onDismiss: () => void
  onExitComplete: () => void
}) {
  const [activeDropZone, setActiveDropZone] =
    useState<ToolInventoryDropZone | null>(null)
  const [activeTooltip, setActiveTooltip] =
    useState<ToolInventoryTooltipState | null>(null)
  const focusScopeRef = useRef<HTMLDivElement>(null)
  const pinnedPanelRef = useRef<HTMLElement>(null)
  const suppressedTooltipFocusToolIdRef = useRef<string | null>(null)
  const openedRef = useRef(false)

  function showToolTooltip(
    tool: ToolGroup,
    action: 'pin' | 'unpin',
    anchorElement: HTMLElement,
  ) {
    if (suppressedTooltipFocusToolIdRef.current === tool.id) {
      suppressedTooltipFocusToolIdRef.current = null
      return
    }

    setActiveTooltip({
      title: tool.name,
      description: action === 'pin' ? 'Click to add' : 'Click to remove',
      anchorElement,
      placement: action === 'pin' ? 'right' : 'left',
    })
  }

  function hideToolTooltip() {
    setActiveTooltip(null)
  }

  function moveTool(
    toolId: string,
    sourceElement: HTMLButtonElement,
    action: () => void,
  ) {
    const sourceRect = sourceElement.getBoundingClientRect()
    flushSync(action)

    const targetElement = Array.from(
      focusScopeRef.current?.querySelectorAll<HTMLButtonElement>(
        '[data-tool-id]',
      ) ?? [],
    ).find((element) => element.dataset.toolId === toolId)
    if (!targetElement) {
      return
    }

    const targetRect = targetElement.getBoundingClientRect()
    suppressedTooltipFocusToolIdRef.current = toolId
    targetElement.focus({ preventScroll: true })
    targetElement.animate(
      [
        {
          transform: `translate3d(${sourceRect.left - targetRect.left}px, ${
            sourceRect.top - targetRect.top
          }px, 0)`,
          opacity: 0.72,
        },
        { transform: 'translate3d(0, 0, 0)', opacity: 1 },
      ],
      {
        duration: 240,
        easing: TALK_TOOL_INVENTORY_EASING,
      },
    )
  }

  useLayoutEffect(() => {
    const inventoryPanel = focusScopeRef.current
    const pinnedPanel = pinnedPanelRef.current
    if (!inventoryPanel || !pinnedPanel) {
      return
    }

    const activeElement = document.activeElement
    if (
      !open &&
      activeElement instanceof HTMLElement &&
      focusScopeRef.current?.contains(activeElement)
    ) {
      activeElement.blur()
    }

    const transition = [
      `transform ${TALK_TOOL_INVENTORY_TRANSITION_MS}ms ${TALK_TOOL_INVENTORY_EASING}`,
      `height ${TALK_TOOL_INVENTORY_TRANSITION_MS}ms ${TALK_TOOL_INVENTORY_EASING}`,
      `opacity ${TALK_TOOL_INVENTORY_TRANSITION_MS}ms ease`,
    ].join(', ')

    if (!openedRef.current && !open) {
      const pinnedRect = pinnedPanel.getBoundingClientRect()
      inventoryPanel.style.transition = 'none'
      inventoryPanel.style.height = ''
      inventoryPanel.style.transform = originRect
        ? `translate3d(${originRect.left - pinnedRect.left}px, ${
            originRect.top - pinnedRect.top
          }px, 0)`
        : 'translate3d(0, 0, 0)'
      inventoryPanel.style.opacity = '0'
      inventoryPanel.style.willChange = 'transform, height, opacity'
      return
    }

    if (open) {
      openedRef.current = true
      inventoryPanel.style.transition = transition
      inventoryPanel.style.transform = 'translate3d(0, 0, 0)'
      inventoryPanel.style.height = ''
      inventoryPanel.style.opacity = '1'
      return
    }

    const currentRect = inventoryPanel.getBoundingClientRect()
    const pinnedRect = pinnedPanel.getBoundingClientRect()
    inventoryPanel.style.transition = transition
    inventoryPanel.style.height = `${currentRect.height}px`
    inventoryPanel.style.transform = 'translate3d(0, 0, 0)'
    // Fix the current rendered height before applying the exit destination.
    void inventoryPanel.offsetHeight
    inventoryPanel.style.height = `${originRect?.height ?? currentRect.height}px`
    inventoryPanel.style.transform = originRect
      ? `translate3d(${originRect.left - pinnedRect.left}px, ${
          originRect.top - pinnedRect.top
        }px, 0)`
      : 'translate3d(0, 0, 0)'
    inventoryPanel.style.opacity = '0'
  }, [open, originRect])

  function handleDragOver(
    event: ReactDragEvent<HTMLElement>,
    dropZone: ToolInventoryDropZone,
  ) {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    setActiveDropZone(dropZone)
  }

  function handleDrop(
    event: ReactDragEvent<HTMLElement>,
    dropZone: ToolInventoryDropZone,
  ) {
    event.preventDefault()
    const toolId = parseDroppedTalkToolId(event.dataTransfer)
    setActiveDropZone(null)
    if (!toolId) {
      return
    }

    if (dropZone === 'pinned') {
      onPinTool(toolId)
    } else {
      onUnpinTool(toolId)
    }
  }

  return (
    <ModalLayer
      onDismiss={onDismiss}
      labelledBy={
        browseToolsOpen
          ? 'integration-picker-title'
          : 'talk-tool-inventory-title'
      }
      positionClassName="fixed"
      zIndexClassName="z-[70]"
      paddingClassName="px-8 py-10"
      panelClassName={`max-w-[1120px] text-[color:var(--talk-foreground-text)] outline-none ${
        browseToolsOpen ? 'w-full' : 'w-fit'
      }`}
      initialFocusRef={focusScopeRef}
      className={`transition-[background-color,backdrop-filter] duration-[260ms] ${
        open
          ? '!bg-[rgba(10,14,18,0.46)] !backdrop-blur-[2px]'
          : '!bg-transparent !backdrop-blur-none'
      }`}
    >
      <div
        ref={focusScopeRef}
        tabIndex={-1}
        className={`relative mx-auto grid max-h-[min(680px,calc(100vh-80px))] items-stretch gap-0 overflow-hidden rounded-[26px] border border-[color:var(--talk-tool-inventory-border)] bg-[color:var(--talk-widget-background)] shadow-[0_18px_50px_rgba(0,0,0,0.24)] outline-none ${
          browseToolsOpen
            ? `h-[min(680px,calc(100vh-80px))] min-h-[520px] w-full ${
                customMcpOpen
                  ? 'grid-cols-1'
                  : 'grid-cols-[minmax(0,1fr)_auto]'
              }`
            : 'min-h-[340px] w-fit grid-cols-[292px_auto]'
        }`}
        onTransitionEnd={(event) => {
          if (
            event.target !== event.currentTarget ||
            event.propertyName !== 'opacity'
          ) {
            return
          }

          if (open) {
            event.currentTarget.style.height = ''
            event.currentTarget.style.willChange = 'auto'
            return
          }

          onExitComplete()
        }}
      >
        <button
          type="button"
          onClick={onDismiss}
          className="absolute right-3 top-3 z-10 grid size-7 place-items-center rounded-full text-[color:var(--talk-widget-control-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-foreground-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
          aria-label={
            browseToolsOpen ? 'Close browse tools' : 'Close customize tools'
          }
        >
          <X className="size-4" />
        </button>
        <section
          className={`flex min-h-0 min-w-0 flex-col overflow-hidden backdrop-blur-2xl transition-shadow ${
            !browseToolsOpen && activeDropZone === 'inventory'
              ? 'ring-1 ring-inset ring-[color:var(--talk-accent-border)]'
              : ''
          }`}
          style={{
            backgroundColor:
              'color-mix(in oklab, var(--talk-widget-background) 52%, var(--talk-input-background))',
          }}
          onDragEnter={
            browseToolsOpen
              ? undefined
              : (event) => handleDragOver(event, 'inventory')
          }
          onDragOver={
            browseToolsOpen
              ? undefined
              : (event) => handleDragOver(event, 'inventory')
          }
          onDrop={
            browseToolsOpen
              ? undefined
              : (event) => handleDrop(event, 'inventory')
          }
          data-testid="talk-tool-inventory-drop-zone"
        >
          {browseToolsOpen ? (
            browseToolsContent
          ) : (
            <>
              <header className="flex min-h-[88px] shrink-0 items-center border-b border-[color:var(--talk-card-inner-border)] px-5 py-4">
                <div className="min-w-0">
                  <h2
                    id="talk-tool-inventory-title"
                    className="text-sm font-semibold uppercase tracking-[0.18em] text-[color:var(--talk-widget-heading-text)]"
                  >
                    Customize tools
                  </h2>
                  <p className="mt-1.5 text-[11px] leading-4 text-[color:var(--talk-widget-control-text)]">
                    Marble can still use other tools.
                  </p>
                </div>
              </header>

              <div
                className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-4"
                onScroll={hideToolTooltip}
              >
                <div className="mb-3">
                  <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--talk-widget-heading-text)]">
                    Other tools
                  </h3>
                </div>
                {inventoryTools.length > 0 ? (
                  <div className="grid grid-cols-[repeat(auto-fill,48px)] content-start gap-2.5">
                    {inventoryTools.map((tool) => (
                      <InventoryToolButton
                        key={tool.id}
                        tool={tool}
                        action="pin"
                        onAction={(element) =>
                          moveTool(tool.id, element, () => onPinTool(tool.id))
                        }
                        onShowTooltip={(element) =>
                          showToolTooltip(tool, 'pin', element)
                        }
                        onHideTooltip={hideToolTooltip}
                        onDragEnd={() => setActiveDropZone(null)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid min-h-24 place-items-center px-3 text-center text-xs leading-5 text-[color:var(--talk-widget-control-text)]">
                    All available tools are pinned.
                  </div>
                )}
                {!providerKeys.openai || !providerKeys.apify ? (
                  <div className="mt-4 space-y-1 border-t border-[color:var(--talk-card-inner-border)] pt-3 text-xs leading-5 text-[color:var(--talk-widget-control-text)]">
                    {!providerKeys.openai ? <p>Add an OpenAI API key to generate and edit images.</p> : null}
                    {!providerKeys.apify ? <p>Add an Apify token for Reddit and other scraping tools.</p> : null}
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="font-semibold text-[color:var(--talk-widget-heading-text)] underline underline-offset-2"
                    >
                      Open Settings
                    </button>
                  </div>
                ) : null}
              </div>

              <footer className="flex h-16 shrink-0 items-center px-5">
                <button
                  type="button"
                  onClick={onConnectMore}
                  className="inline-flex items-center gap-2 rounded-full border border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-button)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[color:var(--talk-accent-button-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
                >
                  <Plus className="size-3.5" />
                  Get more tools
                </button>
              </footer>
            </>
          )}
        </section>

        <section
          ref={pinnedPanelRef}
          className={`${customMcpOpen ? 'hidden' : 'flex'} min-h-0 flex-col overflow-hidden border-l bg-[color:var(--talk-widget-background)] backdrop-blur-2xl transition-shadow ${
            activeDropZone === 'pinned'
              ? 'border-[color:var(--talk-accent-border)] ring-1 ring-inset ring-[color:var(--talk-accent-border)]'
              : 'border-[color:var(--talk-widget-border)]'
          }`}
          style={{ width: TALK_TOOL_WIDGET_WIDTH_PX }}
          onDragEnter={
            browseToolsOpen
              ? undefined
              : (event) => handleDragOver(event, 'pinned')
          }
          onDragOver={
            browseToolsOpen
              ? undefined
              : (event) => handleDragOver(event, 'pinned')
          }
          onDrop={
            browseToolsOpen
              ? undefined
              : (event) => handleDrop(event, 'pinned')
          }
          data-testid="talk-pinned-tools-drop-zone"
        >
          <div
            className={`flex min-h-[88px] shrink-0 items-center px-3.5 py-4 ${
              browseToolsOpen
                ? ''
                : 'border-b border-[color:var(--talk-card-inner-border)]'
            }`}
          >
            <div className="min-w-0">
              <h3 className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--talk-widget-heading-text)]">
                Pinned tools
              </h3>
              <p className="mt-1.5 text-[10px] leading-4 text-[color:var(--talk-widget-control-text)]">
                Shown in your widget
              </p>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-5 pt-4" onScroll={hideToolTooltip}>
            {!browseToolsOpen ? (
              <p className="mb-3 truncate text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--talk-widget-heading-text)]">
                Select to unpin
              </p>
            ) : null}
            <div className="grid min-h-[76px] grid-cols-3 content-start gap-2.5">
              {pinnedTools.length > 0 ? (
                pinnedTools.map((tool) =>
                  browseToolsOpen ? (
                    <div
                      key={tool.id}
                      role="img"
                      aria-label={tool.name}
                      className={`relative ${TALK_TOOL_BUTTON_BASE_CLASS_NAME} border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-tool-button-background)]`}
                    >
                      <img
                        src={getTalkToolIconUrl(tool.iconUrl)}
                        alt=""
                        className={TALK_TOOL_ICON_CLASS_NAME}
                        draggable={false}
                      />
                    </div>
                  ) : (
                    <InventoryToolButton
                      key={tool.id}
                      tool={tool}
                      action="unpin"
                      onAction={(element) =>
                        moveTool(tool.id, element, () => onUnpinTool(tool.id))
                      }
                      onShowTooltip={(element) =>
                        showToolTooltip(tool, 'unpin', element)
                      }
                      onHideTooltip={hideToolTooltip}
                      onDragEnd={() => setActiveDropZone(null)}
                    />
                  ),
                )
              ) : (
                <p className="col-span-3 self-center text-center text-[10px] leading-4 text-[color:var(--talk-widget-control-text)]">
                  {browseToolsOpen
                    ? 'No pinned tools'
                    : 'Click or drop a tool here'}
                </p>
              )}
            </div>
          </div>
        </section>
      </div>
      {activeTooltip ? (
        <TalkToolTooltip {...activeTooltip} compact />
      ) : null}
    </ModalLayer>
  )
}
