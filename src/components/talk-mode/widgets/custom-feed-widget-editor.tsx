import { ArrowLeft, ChevronDown, LoaderCircle, Plus, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ToolGroup } from '../../apps-panel-model'
import {
  getTalkToolIconUrl,
  TALK_TOOL_BUTTON_BASE_CLASS_NAME,
  TALK_TOOL_BUTTON_IDLE_CLASS_NAME,
  TALK_TOOL_ICON_CLASS_NAME,
} from './tool-inventory-model'
import { sameCustomWidgetDataRequest } from './custom-feed-widget-model'
import { getCustomWidgetLayoutOptions } from './custom-widget-layouts'

export type CustomFeedWidgetEditorMode = 'create' | 'edit'

export function CustomWidgetLayoutPreview({
  layout,
}: {
  layout: CustomWidgetLayout
}) {
  if (layout === 'feed-list') {
    return (
      <div className="space-y-1.5">
        {[0, 1].map((row) => (
          <div key={row} className="flex items-center gap-1.5">
            <span className="size-3 rounded-full bg-[color:var(--talk-accent-button)]" />
            <span className="min-w-0 flex-1 space-y-1">
              <span className="block h-1.5 w-4/5 rounded-full bg-[color:var(--talk-widget-heading-text)] opacity-80" />
              <span className="block h-1 w-3/5 rounded-full bg-[color:var(--talk-widget-secondary-text)] opacity-60" />
            </span>
          </div>
        ))}
      </div>
    )
  }

  if (layout === 'numbers-highlight') {
    return (
      <div className="text-center">
        <span className="block text-[20px] font-semibold leading-none text-[color:var(--talk-widget-heading-text)]">
          42
        </span>
        <span className="mt-1 block text-[7px] text-[color:var(--talk-widget-secondary-text)]">
          Page views today
        </span>
      </div>
    )
  }

  if (layout === 'metrics-grid' || layout === 'numbers-grid') {
    return (
      <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
        {[
          ['124', 'Sent'],
          ['35', 'Opens'],
          ['7', 'Clicks'],
          ['0', 'Unsubs'],
        ].map(([value, label]) => (
          <span key={label} className="min-w-0">
            <span className="block text-[10px] font-semibold leading-none text-[color:var(--talk-widget-heading-text)]">
              {value}
            </span>
            <span className="mt-0.5 block truncate text-[6px] text-[color:var(--talk-widget-secondary-text)]">
              {label}
            </span>
          </span>
        ))}
      </div>
    )
  }

  if (layout === 'bar-chart' || layout === 'line-charts') {
    return <svg viewBox="0 0 100 40" className="h-10 w-full text-[color:var(--talk-widget-heading-text)]" aria-hidden="true">
      {layout === 'bar-chart' ? [16, 25, 20, 34, 28].map((height, index) => <rect key={index} x={index * 20 + 2} y={40 - height} width="13" height={height} fill="currentColor" opacity="0.7" />)
        : <path d="M2 35 L25 30 L48 32 L72 18 L98 5" fill="none" stroke="currentColor" strokeWidth="3" />}
    </svg>
  }

  if (layout === 'calendar-agenda') {
    return (
      <div className="space-y-1.5">
        {['9:00', '11:30'].map((time, index) => (
          <div key={time} className="grid grid-cols-[24px_1fr] gap-2">
            <span className="text-[6px] font-semibold text-[color:var(--talk-widget-secondary-text)]">
              {time}
            </span>
            <span className="h-1.5 rounded-full bg-[color:var(--talk-widget-heading-text)] opacity-80" style={{ width: index === 0 ? '82%' : '64%' }} />
          </div>
        ))}
      </div>
    )
  }

  if (layout === 'calendar-itinerary') {
    return (
      <div className="space-y-2">
        {[0, 1].map((row) => (
          <div key={row}>
            <span className="block h-1.5 rounded-full bg-[color:var(--talk-widget-heading-text)] opacity-80" style={{ width: row === 0 ? '78%' : '60%' }} />
            <span className="mt-1 block h-1 w-2/5 rounded-full bg-[color:var(--talk-accent-button)] opacity-80" />
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="grid grid-cols-[22px_1fr] gap-2">
      <span className="text-center">
        <span className="block text-[6px] font-semibold text-[color:var(--talk-widget-secondary-text)]">TODAY</span>
        <span className="block text-[15px] font-semibold leading-none text-[color:var(--talk-widget-heading-text)]">12</span>
      </span>
      <span className="space-y-1.5">
        <span className="block h-2 rounded bg-[color:var(--talk-accent-soft)]" />
        <span className="block h-2 rounded bg-[color:var(--talk-accent-soft)]" />
      </span>
    </div>
  )
}

export function CustomWidgetLayoutPicker({
  display,
  layout,
  disabled = false,
  onChange,
}: {
  display: CustomWidgetDisplay
  layout: CustomWidgetLayout
  disabled?: boolean
  onChange: (layout: CustomWidgetLayout) => void
}) {
  const layouts = getCustomWidgetLayoutOptions(display)
  return (
    <div className={`grid gap-2 ${layouts.length === 1 ? 'grid-cols-1' : 'grid-cols-3'}`}>
      {layouts.map((option) => {
        const selected = layout === option.id
        return (
          <button
            key={option.id}
            type="button"
            disabled={disabled}
            aria-pressed={selected}
            onClick={() => onChange(option.id)}
            className={`rounded-2xl border p-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:opacity-45 ${
              selected
                ? 'border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-soft)]'
                : 'border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] hover:bg-[color:var(--talk-foreground-inner-background-hover)]'
            }`}
          >
            <span className="flex h-12 items-center justify-center rounded-xl bg-[color:var(--talk-foreground-inner-background)] px-2">
              <span className="w-full">
                <CustomWidgetLayoutPreview layout={option.id} />
              </span>
            </span>
            <span className="mt-1.5 block text-center text-[9px] font-semibold text-[color:var(--talk-widget-body-text)]">
              {option.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function CustomWidgetConnectionPicker({
  connectionIds,
  availableConnections,
  disabled = false,
  onChange,
}: {
  connectionIds: string[]
  availableConnections: ToolGroup[]
  disabled?: boolean
  onChange: (connectionIds: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const pickerRef = useRef<HTMLDivElement | null>(null)
  const connectionById = useMemo(
    () => new Map(availableConnections.map((connection) => [connection.id, connection])),
    [availableConnections],
  )
  const selectedConnections = connectionIds
    .map((connectionId) => connectionById.get(connectionId))
    .filter((connection): connection is ToolGroup => Boolean(connection))
  const otherConnections = availableConnections.filter(
    (connection) => !connectionIds.includes(connection.id),
  )

  useLayoutEffect(() => {
    if (open) {
      pickerRef.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [open])

  useEffect(() => {
    if (!open) {
      return
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
      setOpen(false)
    }

    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [open])

  return (
    <div data-custom-widget-connection-picker-open={open ? 'true' : 'false'}>
      <div className="flex flex-wrap gap-2.5">
        {connectionIds.filter((id) => !connectionById.has(id)).map((id) => (
          <button
            key={id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(connectionIds.filter((candidateId) => candidateId !== id))}
            className={`${TALK_TOOL_BUTTON_BASE_CLASS_NAME} text-[color:var(--talk-widget-secondary-text)]`}
            aria-label={`Remove unavailable connection ${id}`}
            title={`Remove ${id}`}
          >
            <span className="truncate">Unavailable connection</span>
            <X className="size-3 shrink-0" />
          </button>
        ))}
        {selectedConnections.map((connection) => (
          <button
            key={connection.id}
            type="button"
            disabled={disabled}
            onClick={() =>
              onChange(connectionIds.filter((candidateId) => candidateId !== connection.id))
            }
            className="group inline-flex h-11 max-w-full items-center gap-2 rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-tool-button-background)] pl-2 pr-2.5 text-[11px] font-semibold text-[color:var(--talk-widget-body-text)] transition hover:border-[color:var(--talk-accent-border)] hover:bg-[color:var(--talk-tool-button-background-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-border)] disabled:opacity-45"
            aria-label={`Remove ${connection.name}`}
            title={`Remove ${connection.name}`}
          >
            <img
              src={getTalkToolIconUrl(connection.iconUrl)}
              alt=""
              className="size-7 shrink-0 rounded-lg object-contain"
              draggable={false}
            />
            <span className="truncate">{connection.name}</span>
            <X className="size-3 shrink-0 opacity-55 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((current) => !current)}
          className={`${TALK_TOOL_BUTTON_BASE_CLASS_NAME} border-dashed border-[color:var(--talk-foreground-inner-border)] text-[color:var(--talk-widget-control-text)] transition hover:border-[color:var(--talk-accent-border)] hover:bg-[color:var(--talk-tool-button-background-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-border)] disabled:opacity-45`}
          aria-label="Add a connection"
          aria-expanded={open}
          title="Add a connection"
        >
          <Plus className="size-5" />
        </button>
      </div>

      {open ? (
        <div
          ref={pickerRef}
          className="mt-3 rounded-2xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] p-3"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--talk-widget-secondary-text)]">
              Add a connection
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="grid size-6 place-items-center rounded-full text-[color:var(--talk-widget-control-text)] hover:bg-[color:var(--talk-foreground-inner-background-hover)]"
              aria-label="Close connection picker"
            >
              <X className="size-3.5" />
            </button>
          </div>
          {otherConnections.length > 0 ? (
            <div className="grid max-h-[150px] grid-cols-[repeat(auto-fill,48px)] content-start gap-2.5 overflow-y-auto">
              {otherConnections.map((connection) => (
                <button
                  key={connection.id}
                  type="button"
                  onClick={() => onChange([...connectionIds, connection.id])}
                  className={`group relative ${TALK_TOOL_BUTTON_BASE_CLASS_NAME} ${TALK_TOOL_BUTTON_IDLE_CLASS_NAME} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-border)]`}
                  aria-label={`Add ${connection.name}`}
                  title={connection.name}
                >
                  <img
                    src={getTalkToolIconUrl(connection.iconUrl)}
                    alt=""
                    className={TALK_TOOL_ICON_CLASS_NAME}
                    draggable={false}
                  />
                  <span className="pointer-events-none absolute -left-1 -top-1 grid size-[18px] place-items-center rounded-full bg-[color:var(--talk-tool-action-badge-background)] text-[color:var(--talk-tool-action-badge-text)] opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    <Plus className="size-3 stroke-[3]" />
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="py-4 text-center text-[11px] text-[color:var(--talk-widget-secondary-text)]">
              Every available connection is attached.
            </p>
          )}
        </div>
      ) : null}
    </div>
  )
}

export function TalkCustomFeedWidgetEditor({
  mode,
  draft,
  availableConnections,
  previewedConfig,
  previewing,
  error,
  onChange,
  onPreview,
  onSave,
  onBack,
  onCancel,
}: {
  mode: CustomFeedWidgetEditorMode
  draft: CustomFeedWidgetConfig
  availableConnections: ToolGroup[]
  previewedConfig: CustomFeedWidgetConfig | null
  previewing: boolean
  error: string
  onChange: (config: CustomFeedWidgetConfig) => void
  onPreview: () => void
  onSave: () => void
  onBack: (() => void) | null
  onCancel: () => void
}) {
  const [connectionPickerOpen, setConnectionPickerOpen] = useState(false)
  const [layoutCustomizationOpen, setLayoutCustomizationOpen] = useState(
    draft.templateId === null,
  )
  const connectionPickerRef = useRef<HTMLDivElement | null>(null)
  const instructionsRef = useRef<HTMLTextAreaElement | null>(null)
  const connectionById = useMemo(
    () => new Map(availableConnections.map((connection) => [connection.id, connection])),
    [availableConnections],
  )
  const selectedConnections = draft.connectionIds
    .map((connectionId) => connectionById.get(connectionId))
    .filter((connection): connection is ToolGroup => Boolean(connection))
  const otherConnections = availableConnections.filter(
    (connection) => !draft.connectionIds.includes(connection.id),
  )
  const canPreview = Boolean(
    draft.name.trim() &&
      draft.instructions.trim() &&
      draft.connectionIds.length > 0,
  )
  const canSave = Boolean(
    canPreview &&
      !previewing &&
      (mode === 'edit' || sameCustomWidgetDataRequest(draft, previewedConfig)),
  )
  const layoutOptions = getCustomWidgetLayoutOptions(draft.display)

  useEffect(() => {
    if (mode === 'create') {
      instructionsRef.current?.focus()
    }
  }, [mode])

  useLayoutEffect(() => {
    if (connectionPickerOpen) {
      connectionPickerRef.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [connectionPickerOpen])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) {
        return
      }

      if (connectionPickerOpen) {
        event.preventDefault()
        setConnectionPickerOpen(false)
        return
      }

      if (previewing) {
        return
      }

      event.preventDefault()
      onCancel()
    }

    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [connectionPickerOpen, onCancel, previewing])

  function addConnection(connectionId: string) {
    onChange({
      ...draft,
      connectionIds: [...draft.connectionIds, connectionId],
    })
  }

  function removeConnection(connectionId: string) {
    onChange({
      ...draft,
      connectionIds: draft.connectionIds.filter(
        (candidateId) => candidateId !== connectionId,
      ),
    })
  }

  const heading =
    mode === 'create' && draft.templateId
      ? 'Set up widget'
      : mode === 'create'
        ? 'Create widget'
        : 'Edit widget'
  const saveLabel = mode === 'create' ? 'Save widget' : 'Save changes'

  return (
    <aside
      className="fixed bottom-24 right-8 top-24 z-[60] flex w-[430px] flex-col overflow-hidden rounded-[28px] border border-[color:var(--talk-widget-border)] bg-[color:var(--talk-widget-background)] text-[color:var(--talk-foreground-text)] shadow-[0_24px_70px_rgba(0,0,0,0.34)] backdrop-blur-2xl"
      aria-labelledby="custom-feed-widget-editor-title"
      data-testid="talk-custom-feed-widget-editor"
    >
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[color:var(--talk-foreground-inner-border)] px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          {onBack ? (
            <button
              type="button"
              disabled={previewing}
              onClick={onBack}
              className="grid size-8 shrink-0 place-items-center rounded-full text-[color:var(--talk-widget-control-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:opacity-45"
              aria-label="Back to browse widgets"
              title="Back to browse widgets"
            >
              <ArrowLeft className="size-4" />
            </button>
          ) : null}
          <div className="min-w-0">
            <h2
              id="custom-feed-widget-editor-title"
              className="truncate text-[12px] font-semibold uppercase tracking-[0.16em] text-[color:var(--talk-widget-heading-text)]"
            >
              {heading}
            </h2>
            <p className="mt-0.5 truncate text-[10px] text-[color:var(--talk-widget-secondary-text)]">
              {mode === 'create'
                ? 'Preview the new widget before saving.'
                : 'Preview is optional. Save now or test changes first.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={previewing}
          onClick={onCancel}
          className="grid size-8 place-items-center rounded-full text-[color:var(--talk-widget-control-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:opacity-45"
          aria-label={`Cancel ${mode === 'create' ? 'widget creation' : 'widget editing'}`}
        >
          <X className="size-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        <label className="block">
          <span className="text-[10px] font-semibold uppercase tracking-[0.13em] text-[color:var(--talk-widget-secondary-text)]">
            Name
          </span>
          <input
            value={draft.name}
            maxLength={48}
            disabled={previewing}
            onChange={(event) => onChange({ ...draft, name: event.target.value })}
            className="mt-2 h-10 w-full rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] px-3 text-[13px] font-medium text-[color:var(--talk-widget-heading-text)] outline-none transition focus:border-[color:var(--talk-accent-border)] focus:ring-2 focus:ring-[color:var(--talk-accent-shadow)] disabled:opacity-60"
          />
        </label>

        <label className="mt-5 block">
          <span className="text-[10px] font-semibold uppercase tracking-[0.13em] text-[color:var(--talk-widget-secondary-text)]">
            What this widget shows
          </span>
          <textarea
            ref={instructionsRef}
            value={draft.instructions}
            maxLength={8_000}
            disabled={previewing}
            onChange={(event) =>
              onChange({ ...draft, instructions: event.target.value })
            }
            spellCheck
            placeholder="Describe what this widget should show..."
            className="mt-2 min-h-[190px] w-full resize-y rounded-2xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] px-3.5 py-3 text-[12px] leading-5 text-[color:var(--talk-widget-body-text)] outline-none transition placeholder:text-[color:var(--talk-widget-secondary-text)] focus:border-[color:var(--talk-accent-border)] focus:ring-2 focus:ring-[color:var(--talk-accent-shadow)] disabled:opacity-60"
          />
        </label>

        <section className="mt-5">
          <div className="flex items-center justify-between">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.13em] text-[color:var(--talk-widget-secondary-text)]">
              Connections
            </h3>
            <span className="text-[10px] text-[color:var(--talk-widget-secondary-text)]">
              Choose at least one
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2.5">
            {selectedConnections.map((connection) => (
              <button
                key={connection.id}
                type="button"
                disabled={previewing}
                onClick={() => removeConnection(connection.id)}
                className="group inline-flex h-11 max-w-full items-center gap-2 rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-tool-button-background)] pl-2 pr-2.5 text-[11px] font-semibold text-[color:var(--talk-widget-body-text)] transition hover:border-[color:var(--talk-accent-border)] hover:bg-[color:var(--talk-tool-button-background-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-border)] disabled:opacity-45"
                aria-label={`Remove ${connection.name}`}
                title={`Remove ${connection.name}`}
              >
                <img
                  src={getTalkToolIconUrl(connection.iconUrl)}
                  alt=""
                  className="size-7 shrink-0 rounded-lg object-contain"
                  draggable={false}
                />
                <span className="truncate">{connection.name}</span>
                <X className="size-3 shrink-0 opacity-55 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
              </button>
            ))}
            <button
              type="button"
              disabled={previewing}
              onClick={() => setConnectionPickerOpen((current) => !current)}
              className={`${TALK_TOOL_BUTTON_BASE_CLASS_NAME} border-dashed border-[color:var(--talk-foreground-inner-border)] text-[color:var(--talk-widget-control-text)] transition hover:border-[color:var(--talk-accent-border)] hover:bg-[color:var(--talk-tool-button-background-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-border)] disabled:opacity-45`}
              aria-label="Add a connection"
              aria-expanded={connectionPickerOpen}
              title="Add a connection"
            >
              <Plus className="size-5" />
            </button>
          </div>

          {connectionPickerOpen ? (
            <div
              ref={connectionPickerRef}
              className="mt-3 rounded-2xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] p-3"
            >
              <div className="mb-2.5 flex items-center justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--talk-widget-secondary-text)]">
                  Add a connection
                </p>
                <button
                  type="button"
                  onClick={() => setConnectionPickerOpen(false)}
                  className="grid size-6 place-items-center rounded-full text-[color:var(--talk-widget-control-text)] hover:bg-[color:var(--talk-foreground-inner-background-hover)]"
                  aria-label="Close connection picker"
                >
                  <X className="size-3.5" />
                </button>
              </div>
              {otherConnections.length > 0 ? (
                <div className="grid max-h-[150px] grid-cols-[repeat(auto-fill,48px)] content-start gap-2.5 overflow-y-auto">
                  {otherConnections.map((connection) => (
                    <button
                      key={connection.id}
                      type="button"
                      onClick={() => addConnection(connection.id)}
                      className={`group relative ${TALK_TOOL_BUTTON_BASE_CLASS_NAME} ${TALK_TOOL_BUTTON_IDLE_CLASS_NAME} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-border)]`}
                      aria-label={`Add ${connection.name}`}
                      title={connection.name}
                    >
                      <img
                        src={getTalkToolIconUrl(connection.iconUrl)}
                        alt=""
                        className={TALK_TOOL_ICON_CLASS_NAME}
                        draggable={false}
                      />
                      <span className="pointer-events-none absolute -left-1 -top-1 grid size-[18px] place-items-center rounded-full bg-[color:var(--talk-tool-action-badge-background)] text-[color:var(--talk-tool-action-badge-text)] opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                        <Plus className="size-3 stroke-[3]" />
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="py-4 text-center text-[11px] text-[color:var(--talk-widget-secondary-text)]">
                  Every available connection is attached.
                </p>
              )}
            </div>
          ) : null}
        </section>

        {layoutOptions.length > 1 ? (
          <details
            className="group/layout mt-5 rounded-2xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)]"
            open={layoutCustomizationOpen}
            onToggle={(event) =>
              setLayoutCustomizationOpen(event.currentTarget.open)
            }
          >
            <summary className="flex h-11 cursor-pointer list-none items-center justify-between px-3.5 text-[11px] font-semibold text-[color:var(--talk-widget-body-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--talk-accent-ring)] [&::-webkit-details-marker]:hidden">
              <span>Customize layout</span>
              <span className="flex items-center gap-2 text-[10px] font-medium text-[color:var(--talk-widget-secondary-text)]">
                {layoutOptions.find((option) => option.id === draft.layout)
                  ?.label ?? draft.layout}
                <ChevronDown className="size-3.5 transition-transform group-open/layout:rotate-180" />
              </span>
            </summary>
            <div className="grid grid-cols-3 gap-2 border-t border-[color:var(--talk-foreground-inner-border)] p-3">
              {layoutOptions.map((option) => {
                const selected = draft.layout === option.id
                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={previewing}
                    aria-pressed={selected}
                    onClick={() => onChange({ ...draft, layout: option.id })}
                    className={`rounded-2xl border p-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:opacity-45 ${
                      selected
                        ? 'border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-soft)]'
                        : 'border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] hover:bg-[color:var(--talk-foreground-inner-background-hover)]'
                    }`}
                  >
                    <span className="flex h-12 items-center justify-center rounded-xl bg-[color:var(--talk-foreground-inner-background)] px-2">
                      <span className="w-full">
                        <CustomWidgetLayoutPreview layout={option.id} />
                      </span>
                    </span>
                    <span className="mt-1.5 block text-center text-[9px] font-semibold text-[color:var(--talk-widget-body-text)]">
                      {option.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </details>
        ) : null}

        {error ? (
          <p className="mt-4 rounded-xl border border-red-400/20 bg-red-400/10 px-3 py-2 text-[11px] leading-4 text-red-200">
            {error}
          </p>
        ) : null}
      </div>

      <footer className="flex min-h-16 shrink-0 items-center justify-end gap-2 border-t border-[color:var(--talk-foreground-inner-border)] px-5 py-3">
        <button
          type="button"
          disabled={previewing}
          onClick={onCancel}
          className="h-9 rounded-full px-4 text-[12px] font-semibold text-[color:var(--talk-widget-secondary-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:opacity-45"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!canPreview || previewing}
          onClick={onPreview}
          className="inline-flex h-9 items-center gap-2 rounded-full border border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-soft)] px-4 text-[12px] font-semibold text-[color:var(--talk-widget-heading-text)] transition hover:bg-[color:var(--talk-tool-button-background-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:opacity-45"
        >
          {previewing ? <LoaderCircle className="size-3.5 animate-spin" /> : null}
          {previewing ? 'Previewing...' : 'Preview on widget'}
        </button>
        <button
          type="button"
          disabled={!canSave}
          onClick={onSave}
          className="h-9 rounded-full bg-[color:var(--talk-accent-button)] px-4 text-[12px] font-semibold text-white transition hover:bg-[color:var(--talk-accent-button-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:cursor-not-allowed disabled:opacity-35"
        >
          {saveLabel}
        </button>
      </footer>
    </aside>
  )
}
