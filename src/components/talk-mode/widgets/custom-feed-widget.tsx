import {
  CUSTOM_WIDGET_REFRESH_INTERVAL_OPTIONS,
  DEFAULT_CUSTOM_WIDGET_REFRESH_INTERVAL_MINUTES,
} from '../../../../shared/custom-widget-refresh.js'
import { getCustomWidgetMetricGroups, isMetricWidgetDisplay, isMetricWidgetResult } from '../../../../shared/custom-widget-metrics.js'
import {
  Activity,
  ArrowBigUp,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  EllipsisVertical,
  Eye,
  ExternalLink,
  Heart,
  LoaderCircle,
  MessageCircle,
  MousePointer2,
  Rss,
  SquareArrowOutUpRight,
  TriangleAlert,
  X,
} from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type { ToolGroup } from '../../apps-panel-model'
import { TalkToolTooltip } from './tool-tooltip'
import {
  formatCalendarDayHeading,
  formatCalendarDayRailLabel,
  formatCalendarEventTime,
  getCalendarEventDate,
  groupCalendarEventsByDay,
  shouldShowCalendarDayHeadings,
  type IndexedCalendarEvent,
} from './custom-calendar-widget-model'
import { CUSTOM_FEED_WIDGET_SURFACE_STYLE } from './custom-feed-widget-style'
import { getTalkToolIconUrl } from './tool-inventory-model'
import { CustomMetricHistory } from './custom-metric-history'
import { CustomWidgetLoading, type CustomWidgetLoadingField } from './custom-widget-loading'
import { formatMetricNumber, getMetricDisplayValue } from '../../../../shared/custom-widget-metrics.js'
import { getCustomWidgetSelectionKey } from '../../../../shared/custom-widget-selection.js'

const CUSTOM_FEED_WIDGET_MENU_ITEM_CLASS_NAME =
  'flex h-8 w-full items-center rounded-xl px-2.5 text-left text-[12px] font-medium text-[color:var(--talk-widget-body-text)] transition hover:bg-[color:var(--talk-tool-button-background-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:cursor-not-allowed disabled:opacity-45'

export const CUSTOM_WIDGET_FRAME_CLASS_NAME =
  'rounded-[18px] border border-[color:var(--talk-widget-border)] bg-[color:var(--talk-widget-background)] shadow-[0_12px_32px_var(--talk-foreground-shadow)] backdrop-blur-2xl'

export const CUSTOM_WIDGET_HEADER_CLASS_NAME =
  'flex h-11 items-center justify-between gap-2 bg-[color:var(--talk-widget-header-background)] px-4'

export const CUSTOM_WIDGET_HEADER_TITLE_CLASS_NAME =
  'truncate text-[11px] font-semibold uppercase tracking-[0.22em] text-[color:var(--talk-widget-header-text)]'

type CustomWidgetActionTarget = {
  selection: CustomWidgetSelection
  actions: string[]
  anchorX: number
  anchorY: number
  trigger: HTMLButtonElement
}


type CustomWidgetResultSource = Pick<ToolGroup, 'iconUrl'>

type CustomWidgetResultInteraction = {
  selections: CustomWidgetSelection[]
  selectionEnabled: boolean
  actionEnabled: boolean
  actionTargetSelection: CustomWidgetSelection | null
  disabled: boolean
  onSelect: (selection: CustomWidgetSelection) => void
  onOpenActions: (
    selection: CustomWidgetSelection,
    actions: string[],
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => void
  onOpenUrl: (url: string) => void
}

const EMPTY_CUSTOM_WIDGET_SELECTIONS: CustomWidgetSelection[] = []

function ignoreCustomWidgetSelection(selection: CustomWidgetSelection) {
  void selection
}

function ignoreCustomWidgetActions(
  selection: CustomWidgetSelection,
  actions: string[],
  event: ReactMouseEvent<HTMLButtonElement>,
) {
  void selection
  void actions
  void event
}

function ignoreCustomWidgetUrl(url: string) {
  void url
}

function getFlowerActionPosition(index: number, count: number) {
  const positions =
    count === 1
      ? [{ x: 0, y: 50, anchor: 'translate(-50%, 0)' }]
      : count === 2
        ? [
            { x: 0, y: -50, anchor: 'translate(-50%, -100%)' },
            { x: 0, y: 50, anchor: 'translate(-50%, 0)' },
          ]
        : [
            { x: 0, y: -50, anchor: 'translate(-50%, -100%)' },
            { x: -68, y: 0, anchor: 'translate(-100%, -50%)' },
            { x: 0, y: 50, anchor: 'translate(-50%, 0)' },
          ]
  return positions[index] ?? positions[0]
}

function formatCompactCount(value: number) {
  return Intl.NumberFormat(undefined, {
    notation: 'compact',
    maximumFractionDigits: value >= 1000 ? 1 : 0,
  }).format(value)
}

function formatRelativeTime(value: string | null) {
  if (value === null) {
    return ''
  }

  const timestamp = new Date(value).getTime()
  if (!Number.isFinite(timestamp)) {
    return ''
  }

  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000))
  if (elapsedMinutes < 1) {
    return 'now'
  }
  if (elapsedMinutes < 60) {
    return `${elapsedMinutes}m ago`
  }

  const elapsedHours = Math.floor(elapsedMinutes / 60)
  if (elapsedHours < 24) {
    return `${elapsedHours}h ago`
  }

  return `${Math.floor(elapsedHours / 24)}d ago`
}

function isSameCustomWidgetSelection(
  left: CustomWidgetSelection,
  right: CustomWidgetSelection,
) {
  return getCustomWidgetSelectionKey(left) === getCustomWidgetSelectionKey(right)
}

function isCustomWidgetSelectionSelected(
  selections: CustomWidgetSelection[],
  selection: CustomWidgetSelection,
) {
  return selections.some((candidate) =>
    isSameCustomWidgetSelection(candidate, selection),
  )
}

function isCustomWidgetSelectionHighlighted(
  selections: CustomWidgetSelection[],
  actionTargetSelection: CustomWidgetSelection | null,
  selection: CustomWidgetSelection,
) {
  return (
    isCustomWidgetSelectionSelected(selections, selection) ||
    Boolean(
      actionTargetSelection &&
        isSameCustomWidgetSelection(actionTargetSelection, selection),
    )
  )
}

function getCustomWidgetSelectionLabel(
  result: CustomWidgetResult | null,
  selection: CustomWidgetSelection,
) {
  if (!result) {
    return ''
  }

  if (selection.kind === 'feed-item' && result.display === 'feed') {
    return result.items[selection.itemIndex]?.title ?? ''
  }
  if (selection.kind === 'numbers-value' && result.display === 'numbers') {
    const group = result.groups[selection.groupIndex]
    const value = group?.values[selection.valueIndex]
    return value
      ? `${group.title ? `${group.title}: ` : ''}${value.label} ${value.value}`
      : ''
  }
  if (selection.kind === 'calendar-event' && result.display === 'calendar') {
    const event = result.events[selection.eventIndex]
    return event ? `${event.title}: ${formatCalendarEventTime(event)}` : ''
  }
  if ((selection.kind === 'metric-value' || selection.kind === 'metric-point') && isMetricWidgetResult(result)) {
    const group = getCustomWidgetMetricGroups(result)[selection.groupIndex]
    const metric = group?.metrics[selection.metricIndex]
    if (!metric) return ''
    if (selection.kind === 'metric-point' && 'history' in metric) {
      const point = metric.history.points[selection.pointIndex]
      return point ? `${metric.label}, ${point.date}: ${formatMetricNumber(point.value, metric.history.currency)}` : ''
    }
    return `${metric.label} ${getMetricDisplayValue(metric)}`
  }

  return ''
}

function getCustomWidgetSelectionSummary(
  result: CustomWidgetResult | null,
  selections: CustomWidgetSelection[],
) {
  if (selections.length === 1) {
    return getCustomWidgetSelectionLabel(result, selections[0])
  }
  return selections.length > 1 ? `${selections.length} selected items` : ''
}

function getSelectionClassName(
  selected: boolean,
  selectionEnabled: boolean,
  actionEnabled = false,
) {
  if (selected) {
    return 'bg-[color:var(--talk-accent-soft)] ring-2 ring-inset ring-[color:var(--talk-accent-ring)]'
  }
  if (selectionEnabled) {
    return 'cursor-pointer hover:bg-[color:var(--talk-accent-soft)] hover:ring-2 hover:ring-inset hover:ring-[color:var(--talk-accent-ring)]'
  }
  return actionEnabled
    ? 'cursor-pointer hover:bg-[color:color-mix(in_oklab,var(--talk-widget-background)_94%,white)] hover:ring-1 hover:ring-inset hover:ring-[color:var(--talk-widget-border)]'
    : ''
}

function FeedMetricIcon({ kind }: { kind: CustomFeedMetricKind }) {
  if (kind === 'score') {
    return <ArrowBigUp className="size-4" />
  }
  if (kind === 'comments' || kind === 'replies') {
    return <MessageCircle className="size-3.5" />
  }
  if (kind === 'likes') {
    return <Heart className="size-3.5" />
  }
  if (kind === 'views') {
    return <Eye className="size-3.5" />
  }
  return <Activity className="size-3.5" />
}

export function CustomWidgetConnectorIcon({
  connection,
  iconUrl = null,
}: {
  connection: CustomWidgetResultSource | null
  iconUrl?: string | null
}) {
  const resolvedIconUrl = iconUrl ?? connection?.iconUrl ?? null

  if (!resolvedIconUrl) {
    return (
      <span className="grid size-5 shrink-0 place-items-center rounded-md bg-[color:var(--talk-foreground-inner-background)] text-[color:var(--talk-widget-header-control-text)]">
        <Rss className="size-3.5" />
      </span>
    )
  }

  return (
    <img
      src={getTalkToolIconUrl(resolvedIconUrl)}
      alt=""
      className="size-5 shrink-0 rounded-md object-contain"
      draggable={false}
    />
  )
}

function NumbersGroup({
  group,
  groupIndex,
  showValues,
  emphasize,
  selections,
  selectionEnabled,
  actionEnabled,
  actionTargetSelection,
  onSelect,
  onOpenActions,
}: {
  group: CustomNumbersGroup
  groupIndex: number
  emphasize: boolean
  showValues: boolean
  selections: CustomWidgetSelection[]
  selectionEnabled: boolean
  actionEnabled: boolean
  actionTargetSelection: CustomWidgetSelection | null
  onSelect: (selection: CustomWidgetSelection) => void
  onOpenActions: (
    selection: CustomWidgetSelection,
    actions: string[],
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => void
}) {
  if (emphasize) {
    const numberValue = group.values[0]
    const valueSelection: CustomWidgetSelection = {
      kind: 'numbers-value',
      groupIndex,
      valueIndex: 0,
    }
    return (
      <button
        type="button"
        disabled={!selectionEnabled && !actionEnabled}
        onClick={(event) => {
          if (selectionEnabled) {
            onSelect(valueSelection)
            return
          }
          onOpenActions(valueSelection, numberValue.actions, event)
        }}
        className={`flex min-h-[156px] w-full flex-col items-center justify-center px-5 py-5 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--talk-accent-ring)] disabled:cursor-default ${getSelectionClassName(
          isCustomWidgetSelectionHighlighted(
            selections,
            actionTargetSelection,
            valueSelection,
          ),
          selectionEnabled,
          actionEnabled,
        )}`}
      >
        {group.title ? (
          <p className="max-w-full truncate text-[11px] font-semibold text-[color:var(--talk-widget-secondary-text)]">
            {group.title}
          </p>
        ) : null}
        <p className="mt-1 max-w-full truncate text-[34px] font-semibold leading-none tracking-[-0.03em] text-[color:var(--talk-widget-heading-text)]">
          {showValues ? numberValue.value : '--'}
        </p>
        <p className="mt-2 text-[11px] font-medium text-[color:var(--talk-widget-secondary-text)]">
          {numberValue.label}
        </p>
      </button>
    )
  }

  return (
    <section className="border-b border-[color:var(--talk-foreground-inner-border)] px-3.5 py-3 last:border-b-0">
      {group.title ? (
        <div className="mb-2.5 flex min-w-0 items-center">
          <h3 className="min-w-0 flex-1 truncate text-[12px] font-semibold text-[color:var(--talk-widget-body-text)]">
            {group.title}
          </h3>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
        {group.values.map((numberValue, valueIndex) => {
          const valueSelection: CustomWidgetSelection = {
            kind: 'numbers-value',
            groupIndex,
            valueIndex,
          }
          return (
            <button
              key={`${numberValue.label}:${valueIndex}`}
              type="button"
              disabled={!selectionEnabled && !actionEnabled}
              onClick={(event) => {
                if (selectionEnabled) {
                  onSelect(valueSelection)
                  return
                }
                onOpenActions(valueSelection, numberValue.actions, event)
              }}
              className={`min-w-0 rounded-xl bg-[color:var(--talk-foreground-inner-background)] px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--talk-accent-ring)] disabled:cursor-default ${getSelectionClassName(
                isCustomWidgetSelectionHighlighted(
                  selections,
                  actionTargetSelection,
                  valueSelection,
                ),
                selectionEnabled,
                actionEnabled,
              )}`}
            >
              <p className="truncate text-[10px] font-medium text-[color:var(--talk-widget-secondary-text)]">
                {numberValue.label}
              </p>
              <p className="mt-0.5 truncate text-[18px] font-semibold leading-6 text-[color:var(--talk-widget-heading-text)]">
                {showValues ? numberValue.value : '--'}
              </p>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function MetricsGroup({
  group,
  groupIndex,
  showValues,
  selections,
  selectionEnabled,
  actionEnabled,
  actionTargetSelection,
  onSelect,
  onOpenActions,
}: {
  group: CustomMetricGroup
  groupIndex: number
  showValues: boolean
  selections: CustomWidgetSelection[]
  selectionEnabled: boolean
  actionEnabled: boolean
  actionTargetSelection: CustomWidgetSelection | null
  onSelect: (selection: CustomWidgetSelection) => void
  onOpenActions: (
    selection: CustomWidgetSelection,
    actions: string[],
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => void
}) {
  const hasHistory = group.metrics.some((metric) => 'history' in metric)
  const columnClassName =
    group.columns === 4
      ? 'grid-cols-4'
      : group.columns === 3
        ? 'grid-cols-3'
        : group.columns === 1 ? 'grid-cols-1' : 'grid-cols-2'

  return (
    <section className={hasHistory ? "custom-metrics-history-group" : "border-b border-[color:var(--talk-foreground-inner-border)] px-3 py-2.5 last:border-b-0"}>
      <div className={hasHistory ? undefined : "rounded-2xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] px-3 py-3"}>
        <div className={hasHistory ? "custom-metrics-history-grid" : `grid gap-x-2 gap-y-3 ${columnClassName}`} style={{ "--metric-columns": group.columns } as CSSProperties}>
          {group.metrics.map((metric, metricIndex) => {
            const metricSelection: CustomWidgetSelection = {
              kind: 'metric-value',
              groupIndex,
              metricIndex,
            }
            if ('history' in metric) {
              const pointSelection = (pointIndex: number): CustomWidgetMetricPointSelection => ({
                kind: 'metric-point', groupIndex, metricIndex, pointIndex,
              })
              return <CustomMetricHistory key={`${metric.label}:${metricIndex}`} metric={metric} showValues={showValues}
                selected={isCustomWidgetSelectionHighlighted(selections, actionTargetSelection, metricSelection)}
                highlighted={metric.history.points.flatMap((_, pointIndex) =>
                  isCustomWidgetSelectionHighlighted(selections, actionTargetSelection, pointSelection(pointIndex)) ? [pointIndex] : [])}
                onMetricClick={selectionEnabled || actionEnabled ? (event) => {
                  if (selectionEnabled) onSelect(metricSelection)
                  else onOpenActions(metricSelection, metric.actions, event)
                } : undefined}
                onPointClick={selectionEnabled || actionEnabled ? (pointIndex, event) => {
                  if (selectionEnabled) onSelect(pointSelection(pointIndex))
                  else onOpenActions(pointSelection(pointIndex), metric.history.points[pointIndex].actions, event)
                } : undefined} />
            }
            return (
              <button
                key={`${metric.label}:${metricIndex}`}
                type="button"
                disabled={!selectionEnabled && !actionEnabled}
                onClick={(event) => {
                  if (selectionEnabled) {
                    onSelect(metricSelection)
                    return
                  }
                  onOpenActions(metricSelection, metric.actions, event)
                }}
                className={`min-w-0 rounded-lg px-1.5 py-1 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--talk-accent-ring)] disabled:cursor-default ${getSelectionClassName(
                  isCustomWidgetSelectionHighlighted(
                    selections,
                    actionTargetSelection,
                    metricSelection,
                  ),
                  selectionEnabled,
                  actionEnabled,
                )}`}
              >
                <p className="truncate text-[9px] font-medium text-[color:var(--talk-widget-secondary-text)]">
                  {metric.label}
                </p>
                <p className="mt-0.5 truncate text-[18px] font-semibold leading-5 text-[color:var(--talk-widget-heading-text)]">
                  {showValues ? metric.value : '--'}
                </p>
                {showValues && metric.detail ? (
                  <p className="mt-0.5 truncate text-[9px] text-[color:var(--talk-widget-control-text)]">
                    {metric.detail}
                  </p>
                ) : null}
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function FeedItemRow({
  item,
  itemIndex,
  showValues,
  selections,
  selectionEnabled,
  actionEnabled,
  actionTargetSelection,
  disabled,
  showExternalLink,
  onSelect,
  onOpenActions,
  onOpenUrl,
}: {
  item: CustomFeedItem
  itemIndex: number
  showValues: boolean
  selections: CustomWidgetSelection[]
  selectionEnabled: boolean
  actionEnabled: boolean
  actionTargetSelection: CustomWidgetSelection | null
  disabled: boolean
  showExternalLink: boolean
  onSelect: (selection: CustomWidgetSelection) => void
  onOpenActions: (
    selection: CustomWidgetSelection,
    actions: string[],
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => void
  onOpenUrl: (url: string) => void
}) {
  const itemSelection: CustomWidgetSelection = {
    kind: 'feed-item',
    itemIndex,
  }
  const highlighted = isCustomWidgetSelectionHighlighted(
    selections,
    actionTargetSelection,
    itemSelection,
  )

  return (
    <div className="group/feed-item relative border-b border-[color:var(--talk-widget-row-divider)] last:border-b-0">
      <button
        type="button"
        disabled={!selectionEnabled && !actionEnabled}
        onClick={(event) => {
          if (selectionEnabled) {
            onSelect(itemSelection)
            return
          }
          onOpenActions(itemSelection, item.actions, event)
        }}
        className={`flex min-h-[118px] w-full flex-col justify-center px-3.5 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--talk-accent-ring)] disabled:cursor-default ${getSelectionClassName(
          highlighted,
          selectionEnabled,
          actionEnabled,
        )}`}
      >
        <div className="flex w-full items-center gap-2.5">
          <span className="min-w-0 flex-1 truncate text-[13px] font-normal text-[color:var(--talk-widget-body-text)]">
            {item.source}
          </span>
          {showValues && item.publishedAt ? (
            <span className="shrink-0 rounded-full border border-[color:var(--talk-widget-border)] px-2.5 py-0.5 text-[11px] text-[color:var(--talk-widget-secondary-text)]">
              {formatRelativeTime(item.publishedAt)}
            </span>
          ) : null}
        </div>
        <p className="mt-2 line-clamp-2 pr-7 text-[15px] font-semibold leading-5 text-[color:var(--talk-widget-heading-text)]">
          {item.title}
        </p>
        {item.summary ? (
          <p className="mt-1 line-clamp-1 pr-7 text-[12px] leading-[18px] text-[color:var(--talk-widget-secondary-text)]">
            {item.summary}
          </p>
        ) : null}
        {item.metrics.length > 0 ? (
          <div className="mt-2 flex items-center gap-4 pr-7 text-[12px] text-[color:var(--talk-widget-secondary-text)]">
            {item.metrics.map((metric) => (
              <span
                key={`${metric.kind}:${metric.label}`}
                className="inline-flex items-center gap-1.5"
                title={metric.label}
              >
                <FeedMetricIcon kind={metric.kind} />
                {showValues ? formatCompactCount(metric.value) : '--'}
              </span>
            ))}
          </div>
        ) : null}
      </button>
      {item.url && showExternalLink ? (
        <button
          type="button"
          disabled={disabled}
          onClick={(event) => {
            event.stopPropagation()
            onOpenUrl(item.url as string)
          }}
          className="absolute bottom-3 right-3 grid size-7 place-items-center rounded-full bg-[color:var(--talk-foreground-inner-background)] text-[color:var(--talk-widget-control-text)] opacity-0 shadow-sm transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] group-hover/feed-item:opacity-100 group-focus-within/feed-item:opacity-100 disabled:pointer-events-none"
          aria-label={`Open ${item.title} in the browser`}
          title="Open link"
        >
          <ExternalLink className="size-3.5" />
        </button>
      ) : null}
    </div>
  )
}

function CalendarEventRow({
  event,
  eventIndex,
  layout,
  selections,
  selectionEnabled,
  actionEnabled,
  actionTargetSelection,
  disabled,
  showExternalLink,
  onSelect,
  onOpenActions,
  onOpenUrl,
}: {
  event: CustomCalendarEvent
  eventIndex: number
  layout: CustomWidgetLayout
  selections: CustomWidgetSelection[]
  selectionEnabled: boolean
  actionEnabled: boolean
  actionTargetSelection: CustomWidgetSelection | null
  disabled: boolean
  showExternalLink: boolean
  onSelect: (selection: CustomWidgetSelection) => void
  onOpenActions: (
    selection: CustomWidgetSelection,
    actions: string[],
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => void
  onOpenUrl: (url: string) => void
}) {
  const eventSelection: CustomWidgetSelection = {
    kind: 'calendar-event',
    eventIndex,
  }
  const highlighted = isCustomWidgetSelectionHighlighted(
    selections,
    actionTargetSelection,
    eventSelection,
  )
  const supportingText = event.location ?? event.description
  const rowClassName =
    layout === 'calendar-agenda'
      ? 'grid min-h-[76px] grid-cols-[76px_minmax(0,1fr)] items-start gap-3 px-3.5 py-3'
      : layout === 'calendar-itinerary'
        ? 'flex min-h-[88px] flex-col justify-center px-3.5 py-3'
        : 'flex min-h-[64px] flex-col justify-center rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] px-3 py-2.5'

  return (
    <div
      className={`group/calendar-event relative ${
        layout === 'calendar-days'
          ? ''
          : 'border-b border-[color:var(--talk-widget-border)] last:border-b-0'
      }`}
    >
      <button
        type="button"
        disabled={!selectionEnabled && !actionEnabled}
        onClick={(clickEvent) => {
          if (selectionEnabled) {
            onSelect(eventSelection)
            return
          }
          onOpenActions(eventSelection, event.actions, clickEvent)
        }}
        className={`w-full text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--talk-accent-ring)] disabled:cursor-default ${rowClassName} ${getSelectionClassName(
          highlighted,
          selectionEnabled,
          actionEnabled,
        )}`}
      >
        {layout === 'calendar-agenda' ? (
          <>
            <CalendarEventTime event={event} className="pt-0.5 leading-4" />
            <span className="min-w-0 pr-7">
              <span className="block line-clamp-2 text-[14px] font-semibold leading-[18px] text-[color:var(--talk-widget-heading-text)]">
                {event.title}
              </span>
              {supportingText ? (
                <span className="mt-1 block truncate text-[11px] text-[color:var(--talk-widget-secondary-text)]">
                  {supportingText}
                </span>
              ) : null}
            </span>
          </>
        ) : (
          <>
            <span className="block line-clamp-2 pr-7 text-[14px] font-semibold leading-[18px] text-[color:var(--talk-widget-heading-text)]">
              {event.title}
            </span>
            <CalendarEventTime event={event} className="mt-1 block pr-7" />
            {supportingText ? (
              <span className="mt-1 block truncate pr-7 text-[11px] text-[color:var(--talk-widget-secondary-text)]">
                {supportingText}
              </span>
            ) : null}
          </>
        )}
      </button>
      {event.url && showExternalLink ? (
        <button
          type="button"
          disabled={disabled}
          onClick={(clickEvent) => {
            clickEvent.stopPropagation()
            onOpenUrl(event.url as string)
          }}
          className="absolute bottom-3 right-3 grid size-7 place-items-center rounded-full bg-[color:var(--talk-widget-background)] text-[color:var(--talk-widget-control-text)] opacity-0 shadow-sm transition hover:text-[color:var(--talk-widget-heading-text)] focus:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] group-hover/calendar-event:opacity-100 group-focus-within/calendar-event:opacity-100 disabled:pointer-events-none"
          aria-label={`Open ${event.title} in the browser`}
          title="Open event"
        >
          <ExternalLink className="size-3.5" />
        </button>
      ) : null}
    </div>
  )
}

function CalendarEventTime({
  event,
  className = '',
}: {
  event: CustomCalendarEvent
  className?: string
}) {
  return (
    <span
      className={`text-[11px] font-semibold text-[color:var(--talk-widget-body-text)] ${className}`}
    >
      {formatCalendarEventTime(event)}
    </span>
  )
}

function CalendarDayHeading({ event }: { event: CustomCalendarEvent }) {
  return (
    <div className="border-b border-[color:var(--talk-widget-border)] bg-[color:var(--talk-foreground-inner-background)] px-3.5 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--talk-widget-secondary-text)]">
        {formatCalendarDayHeading(event)}
      </p>
    </div>
  )
}

function CalendarEvents({
  events,
  layout,
  expanded,
  selections,
  selectionEnabled,
  actionEnabled,
  actionTargetSelection,
  disabled,
  showExternalLinks,
  onSelect,
  onOpenActions,
  onOpenUrl,
}: {
  events: CustomCalendarEvent[]
  layout: CustomWidgetLayout
  expanded: boolean
  selections: CustomWidgetSelection[]
  selectionEnabled: boolean
  actionEnabled: boolean
  actionTargetSelection: CustomWidgetSelection | null
  disabled: boolean
  showExternalLinks: boolean
  onSelect: (selection: CustomWidgetSelection) => void
  onOpenActions: (
    selection: CustomWidgetSelection,
    actions: string[],
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => void
  onOpenUrl: (url: string) => void
}) {
  const indexedEvents = events.map((event, eventIndex) => ({
    event,
    eventIndex,
  }))
  const visibleEvents = expanded ? indexedEvents : indexedEvents.slice(0, 1)
  const dayGroups = groupCalendarEventsByDay(visibleEvents)
  const showDayHeadings = shouldShowCalendarDayHeadings(events)

  function renderEventRows(dayEvents: IndexedCalendarEvent[]) {
    return dayEvents.map(({ event, eventIndex }) => (
      <CalendarEventRow
        key={`${event.startsAt}:${event.title}:${eventIndex}`}
        event={event}
        eventIndex={eventIndex}
        layout={layout}
        selections={selections}
        selectionEnabled={selectionEnabled}
        actionEnabled={actionEnabled}
        actionTargetSelection={actionTargetSelection}
        disabled={disabled}
        showExternalLink={showExternalLinks}
        onSelect={onSelect}
        onOpenActions={onOpenActions}
        onOpenUrl={onOpenUrl}
      />
    ))
  }

  if (layout !== 'calendar-days') {
    return (
      <>
        {dayGroups.map(({ dayKey, events: dayEvents }) => (
          <section key={dayKey}>
            {showDayHeadings ? (
              <CalendarDayHeading event={dayEvents[0].event} />
            ) : null}
            {renderEventRows(dayEvents)}
          </section>
        ))}
      </>
    )
  }

  return (
    <div className="space-y-3 px-3 py-3">
      {dayGroups.map(({ dayKey, events: dayEvents }) => {
        const firstEvent = dayEvents[0].event
        const date = getCalendarEventDate(firstEvent)
        return (
          <section key={dayKey} className="grid grid-cols-[54px_minmax(0,1fr)] gap-2.5">
            <div className="pt-1 text-center">
              <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[color:var(--talk-widget-secondary-text)]">
                {formatCalendarDayRailLabel(firstEvent)}
              </p>
              <p className="mt-0.5 text-[26px] font-semibold leading-none text-[color:var(--talk-widget-heading-text)]">
                {Number.isFinite(date.getTime()) ? date.getDate() : ''}
              </p>
            </div>
            <div className="space-y-2">{renderEventRows(dayEvents)}</div>
          </section>
        )
      })}
    </div>
  )
}

export function CustomWidgetResultContent({
  result,
  layout,
  expanded,
  interaction,
  showValues = true,
}: {
  showValues?: boolean
  result: CustomWidgetResult
  layout: CustomWidgetLayout
  expanded: boolean
  interaction: CustomWidgetResultInteraction | null
}) {
  const selections = interaction
    ? interaction.selections
    : EMPTY_CUSTOM_WIDGET_SELECTIONS
  const selectionEnabled = interaction?.selectionEnabled ?? false
  const actionEnabled = interaction?.actionEnabled ?? false
  const actionTargetSelection = interaction?.actionTargetSelection ?? null
  const disabled = interaction?.disabled ?? true
  const showExternalLinks = interaction !== null
  const onSelect = interaction?.onSelect ?? ignoreCustomWidgetSelection
  const onOpenActions = interaction?.onOpenActions ?? ignoreCustomWidgetActions
  const onOpenUrl = interaction?.onOpenUrl ?? ignoreCustomWidgetUrl

  if (result.display === 'feed') {
    const feedItems = expanded ? result.items : result.items.slice(0, 1)
    return (
      <div
        className={`${expanded ? 'max-h-[354px] overflow-y-auto' : ''} [scrollbar-color:var(--talk-widget-control-text)_transparent] [scrollbar-width:thin]`}
      >
        {feedItems.map((item, itemIndex) => (
          <FeedItemRow
            showValues={showValues}
            key={`${item.source}:${item.title}:${itemIndex}`}
            item={item}
            itemIndex={itemIndex}
            selections={selections}
            selectionEnabled={selectionEnabled}
            actionEnabled={actionEnabled}
            actionTargetSelection={actionTargetSelection}
            disabled={disabled}
            showExternalLink={showExternalLinks}
            onSelect={onSelect}
            onOpenActions={onOpenActions}
            onOpenUrl={onOpenUrl}
          />
        ))}
      </div>
    )
  }

  if (result.display === 'numbers') {
    const numberGroups = expanded ? result.groups : result.groups.slice(0, 1)
    return (
      <div className="max-h-[300px] overflow-y-auto [scrollbar-color:var(--talk-widget-control-text)_transparent] [scrollbar-width:thin]">
        {numberGroups.map((group, groupIndex) => (
          <NumbersGroup
            showValues={showValues}
            key={`${group.title ?? 'numbers'}:${groupIndex}`}
            group={group}
            groupIndex={groupIndex}
            emphasize={
              result.groups.length === 1 && group.values.length === 1
            }
            selections={selections}
            selectionEnabled={selectionEnabled}
            actionEnabled={actionEnabled}
            actionTargetSelection={actionTargetSelection}
            onSelect={onSelect}
            onOpenActions={onOpenActions}
          />
        ))}
      </div>
    )
  }

  if (isMetricWidgetResult(result)) {
    const groups = getCustomWidgetMetricGroups(result)
    const hasHistory = groups.some((group) => group.metrics.some((metric) => 'history' in metric))
    const metricGroups = expanded ? groups : groups.slice(0, 1)
    return (
      <div className={`${hasHistory ? "max-h-[660px]" : "max-h-[300px]"} overflow-y-auto [scrollbar-color:var(--talk-widget-control-text)_transparent] [scrollbar-width:thin]`}>
        {metricGroups.map((group, groupIndex) => (
          <MetricsGroup
            showValues={showValues}
            key={`${groupIndex}:${result.updatedAt}`}
            group={group}
            groupIndex={groupIndex}
            selections={selections}
            selectionEnabled={selectionEnabled}
            actionEnabled={actionEnabled}
            actionTargetSelection={actionTargetSelection}
            onSelect={onSelect}
            onOpenActions={onOpenActions}
          />
        ))}
      </div>
    )
  }

  return (
    <div
      className={`${expanded ? 'max-h-[354px] overflow-y-auto' : ''} [scrollbar-color:var(--talk-widget-control-text)_transparent] [scrollbar-width:thin]`}
    >
      <CalendarEvents
        events={result.events}
        layout={layout}
        expanded={expanded}
        selections={selections}
        selectionEnabled={selectionEnabled}
        actionEnabled={actionEnabled}
        actionTargetSelection={actionTargetSelection}
        disabled={disabled}
        showExternalLinks={showExternalLinks}
        onSelect={onSelect}
        onOpenActions={onOpenActions}
        onOpenUrl={onOpenUrl}
      />
    </div>
  )
}

export function TalkCustomFeedWidget({
  config,
  result,
  primaryConnection,
  minimized,
  expanded,
  preview,
  loading,
  loadingFields,
  error,
  providerSetupMessage,
  refreshPauseReason = null,
  refreshIntervalMinutes = DEFAULT_CUSTOM_WIDGET_REFRESH_INTERVAL_MINUTES,
  onRefreshIntervalChange,
  disabled,
  listToggleDisabled,
  dragging,
  onRefresh,
  onEdit,
  onToggleExpanded,
  onToggleMinimized,
  onRemove,
  onOpenUrl,
  onActivate,
  onInteractionActiveChange,
  onAsk,
  onContinueAsTask,
  onPointerDown,
}: {
  config: CustomFeedWidgetConfig
  result: CustomWidgetResult | null
  primaryConnection: ToolGroup | null
  minimized: boolean
  expanded: boolean
  preview: boolean
  loading: boolean
  loadingFields?: CustomWidgetLoadingField[]
  error: string
  providerSetupMessage?: string | null
  refreshPauseReason?: string | null
  refreshIntervalMinutes?: number
  onRefreshIntervalChange?: (intervalMinutes: number) => void
  disabled: boolean
  listToggleDisabled: boolean
  dragging: boolean
  onRefresh: () => void
  onEdit: () => void
  onToggleExpanded: () => void
  onToggleMinimized: () => void
  onRemove: () => void
  onOpenUrl: (url: string) => void
  onActivate: () => void
  onInteractionActiveChange?: (widgetId: string, active: boolean) => void
  onAsk: (
    selections: CustomWidgetSelection[],
    question: string,
    history: CustomWidgetQuestionHistoryTurn[],
    runId: string,
  ) => Promise<string>
  onContinueAsTask: (
    selections: CustomWidgetSelection[],
    history: CustomWidgetQuestionHistoryTurn[],
    existingTaskCardId: string | null,
  ) => Promise<string>
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void
}) {
  const [optionsMenuOpen, setOptionsMenuOpen] = useState(false)
  const warningMessage = providerSetupMessage || error || refreshPauseReason
  const warningTitle = providerSetupMessage ? 'Setup required' : error ? 'Widget error' : 'Auto-refresh paused'
  const [warningAnchor, setWarningAnchor] = useState<HTMLElement | null>(null)
  const [askOpen, setAskOpen] = useState(false)
  const [pickMode, setPickMode] = useState(false)
  const [question, setQuestion] = useState('')
  const [selections, setSelections] = useState<CustomWidgetSelection[]>([])
  const [answer, setAnswer] = useState('')
  const [answeredQuestion, setAnsweredQuestion] = useState('')
  const [answerContextLabel, setAnswerContextLabel] = useState('')
  const [answerSelections, setAnswerSelections] = useState<
    CustomWidgetSelection[]
  >([])
  const [answerVisible, setAnswerVisible] = useState(false)
  const [questionHistory, setQuestionHistory] = useState<
    CustomWidgetQuestionHistoryTurn[]
  >([])
  const [pendingQuestion, setPendingQuestion] = useState('')
  const [asking, setAsking] = useState(false)
  const [questionError, setQuestionError] = useState('')
  const [continuedTaskCardId, setContinuedTaskCardId] = useState<string | null>(
    null,
  )
  const [continuingAsTask, setContinuingAsTask] = useState(false)
  const [continueTaskError, setContinueTaskError] = useState('')
  const [actionTarget, setActionTarget] =
    useState<CustomWidgetActionTarget | null>(null)
  const [flowerBloomed, setFlowerBloomed] = useState(false)
  const optionsMenuRootRef = useRef<HTMLDivElement | null>(null)
  const flowerMenuRef = useRef<HTMLDivElement | null>(null)
  const widgetRootRef = useRef<HTMLElement | null>(null)
  const questionInputRef = useRef<HTMLInputElement | null>(null)
  const activeQuestionRunIdRef = useRef<string | null>(null)
  const latestResultRef = useRef(result)
  latestResultRef.current = result
  const feedItems = result?.display === 'feed' ? result.items : []
  const numberGroups = result?.display === 'numbers' ? result.groups : []
  const metricGroups = getCustomWidgetMetricGroups(result)
  const calendarEvents = result?.display === 'calendar' ? result.events : []
  const resultEntryCount =
    result?.display === 'feed'
      ? feedItems.length
      : result?.display === 'numbers'
        ? numberGroups.length
        : isMetricWidgetResult(result)
          ? metricGroups.length
          : calendarEvents.length
  const numberValueCount = numberGroups.reduce(
    (total, group) => total + group.values.length,
    0,
  )
  const resultCountLabel =
    result?.display === 'calendar'
      ? `${calendarEvents.length} ${calendarEvents.length === 1 ? 'event' : 'events'}`
      : isMetricWidgetResult(result)
      ? ''
      : result?.display === 'numbers'
      ? `${numberValueCount} ${numberValueCount === 1 ? 'value' : 'values'}`
      : `${feedItems.length} ${feedItems.length === 1 ? 'item' : 'items'}`
  const updatedLabel = result ? `Updated ${formatRelativeTime(result.updatedAt)}` : ''
  const selectedContexts = selections.map((selection) => ({
    selection,
    label: getCustomWidgetSelectionLabel(result, selection),
  }))
  const selectionEnabled = pickMode && !asking && !providerSetupMessage
  const actionEnabled = !disabled && !loading && !asking && !providerSetupMessage
  const hasQuestion = question.trim().length > 0
  const interactionActive = askOpen || hasQuestion || asking || questionHistory.length > 0 || actionTarget !== null
  const flowerActions = actionTarget
    ? [
        ...actionTarget.actions.map((label) => ({
          kind: 'submit' as const,
          label,
        })),
        { kind: 'compose' as const, label: 'Ask about this' },
      ]
    : []

  useEffect(() => {
    onInteractionActiveChange?.(config.id, interactionActive)
  }, [config.id, interactionActive, onInteractionActiveChange])

  useEffect(() => () => {
    onInteractionActiveChange?.(config.id, false)
  }, [config.id, onInteractionActiveChange])

  useEffect(() => {
    setAskOpen(false)
    setSelections([])
    setPickMode(false)
    setAnswer('')
    setAnsweredQuestion('')
    setAnswerContextLabel('')
    setAnswerSelections([])
    setAnswerVisible(false)
    setQuestionHistory([])
    setPendingQuestion('')
    setQuestionError('')
    setContinuedTaskCardId(null)
    setContinueTaskError('')
    setActionTarget(null)
  }, [config.id, config.templateId, result])

  useEffect(
    () => () => {
      const activeRunId = activeQuestionRunIdRef.current
      if (activeRunId) {
        void window.marble.stopCodexRun(activeRunId, {
          completeSilently: true,
          finalizeImmediately: true,
        })
      }
    },
    [config.id, config.templateId],
  )

  useEffect(() => {
    if (!disabled && !loading && !providerSetupMessage) {
      return
    }

    setAskOpen(false)
    setSelections([])
    setPickMode(false)
    setActionTarget(null)
  }, [disabled, loading, providerSetupMessage])

  useEffect(() => {
    if (!actionTarget) {
      setFlowerBloomed(false)
      return
    }
    const activeActionTarget = actionTarget
    const triggerBounds = activeActionTarget.trigger.getBoundingClientRect()

    const animationFrame = window.requestAnimationFrame(() => {
      setFlowerBloomed(true)
      flowerMenuRef.current
        ?.querySelector<HTMLButtonElement>('button')
        ?.focus()
    })
    function handleDocumentPointerDown(event: PointerEvent) {
      const target = event.target
      if (target instanceof Node) {
        if (
          flowerMenuRef.current?.contains(target) ||
          activeActionTarget.trigger.contains(target)
        ) {
          return
        }
      }
      setActionTarget(null)
    }
    function handleDocumentKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        activeActionTarget.trigger.focus()
        setActionTarget(null)
      }
    }
    function handleViewportChange() {
      setActionTarget(null)
    }
    function handleScroll() {
      const bounds = activeActionTarget.trigger.getBoundingClientRect()
      if (bounds.left !== triggerBounds.left || bounds.top !== triggerBounds.top) {
        setActionTarget(null)
      }
    }

    document.addEventListener('pointerdown', handleDocumentPointerDown, true)
    document.addEventListener('keydown', handleDocumentKeyDown, true)
    window.addEventListener('resize', handleViewportChange)
    window.addEventListener('scroll', handleScroll, true)
    return () => {
      window.cancelAnimationFrame(animationFrame)
      document.removeEventListener(
        'pointerdown',
        handleDocumentPointerDown,
        true,
      )
      document.removeEventListener('keydown', handleDocumentKeyDown, true)
      window.removeEventListener('resize', handleViewportChange)
      window.removeEventListener('scroll', handleScroll, true)
    }
  }, [actionTarget])

  useEffect(() => {
    if (!optionsMenuOpen) {
      return
    }

    function handleDocumentPointerDown(event: PointerEvent) {
      const target = event.target
      if (
        target instanceof Node &&
        optionsMenuRootRef.current?.contains(target)
      ) {
        return
      }

      setOptionsMenuOpen(false)
    }

    document.addEventListener('pointerdown', handleDocumentPointerDown, true)
    return () => {
      document.removeEventListener('pointerdown', handleDocumentPointerDown, true)
    }
  }, [optionsMenuOpen])

  useEffect(() => {
    if (!askOpen || asking) {
      return
    }

    function handleDocumentPointerDown(event: PointerEvent) {
      const target = event.target
      if (target instanceof Node && widgetRootRef.current?.contains(target)) {
        return
      }

      setAskOpen(false)
    }

    document.addEventListener('pointerdown', handleDocumentPointerDown, true)
    return () => {
      document.removeEventListener('pointerdown', handleDocumentPointerDown, true)
    }
  }, [askOpen, asking])

  function runMenuAction(action: () => void) {
    setOptionsMenuOpen(false)
    action()
  }

  function handleSelect(nextSelection: CustomWidgetSelection) {
    if (!selectionEnabled) {
      return
    }

    onActivate()
    setSelections((current) =>
      isCustomWidgetSelectionSelected(current, nextSelection)
        ? current.filter(
            (selection) =>
              !isSameCustomWidgetSelection(selection, nextSelection),
          )
        : [...current, nextSelection],
    )
    setQuestionError('')
  }

  function handleOpenActions(
    selection: CustomWidgetSelection,
    actions: string[],
    event: ReactMouseEvent<HTMLButtonElement>,
  ) {
    if (!actionEnabled) {
      return
    }

    if (
      actionTarget &&
      isSameCustomWidgetSelection(actionTarget.selection, selection)
    ) {
      setActionTarget(null)
      return
    }

    const bounds = event.currentTarget.getBoundingClientRect()
    const widgetBounds = widgetRootRef.current?.getBoundingClientRect()
    if (!widgetBounds) {
      return
    }
    onActivate()
    setAskOpen(false)
    setQuestionError('')
    setActionTarget({
      selection,
      actions,
      anchorX: bounds.left + bounds.width / 2 - widgetBounds.left,
      anchorY: bounds.top + bounds.height / 2 - widgetBounds.top,
      trigger: event.currentTarget,
    })
  }

  async function submitQuestion(
    nextQuestion: string,
    nextSelections: CustomWidgetSelection[],
  ) {
    const trimmedQuestion = nextQuestion.trim()
    if (!result || !trimmedQuestion || asking) {
      return
    }

    setActionTarget(null)
    setSelections(nextSelections)
    setAsking(true)
    setPickMode(false)
    setQuestionError('')
    setPendingQuestion(trimmedQuestion)
    setAnswerVisible(true)
    setAskOpen(false)
    setQuestion('')
    questionInputRef.current?.blur()
    const questionResult = result
    const questionSelectionLabel = getCustomWidgetSelectionSummary(
      result,
      nextSelections,
    )
    const questionSelections = nextSelections.map((selection) => ({
      ...selection,
    }))
    const historyAtSubmit = questionHistory
    const runId = crypto.randomUUID()
    activeQuestionRunIdRef.current = runId
    try {
      const nextAnswer = await onAsk(
        nextSelections,
        trimmedQuestion,
        historyAtSubmit,
        runId,
      )
      if (latestResultRef.current !== questionResult) {
        setQuestion(trimmedQuestion)
        setSelections([])
        setAskOpen(true)
        setQuestionError(
          'This widget updated while Marble was answering. Ask again about the new result.',
        )
        return
      }
      setAnswer(nextAnswer)
      setAnsweredQuestion(trimmedQuestion)
      setAnswerContextLabel(questionSelectionLabel)
      setAnswerSelections(questionSelections)
      setContinuedTaskCardId(null)
      setContinueTaskError('')
      setQuestionHistory(
        [...historyAtSubmit, { question: trimmedQuestion, answer: nextAnswer }].slice(
          -6,
        ),
      )
    } catch (askError) {
      setQuestion(trimmedQuestion)
      setSelections(latestResultRef.current === questionResult ? questionSelections : [])
      setAskOpen(true)
      setQuestionError(
        askError instanceof Error
          ? askError.message
          : 'Marble could not answer this question.',
      )
    } finally {
      if (activeQuestionRunIdRef.current === runId) {
        activeQuestionRunIdRef.current = null
      }
      setPendingQuestion('')
      setAsking(false)
    }
  }

  function handleAskSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submitQuestion(question, selections)
  }

  function handleComposeAboutActionTarget() {
    if (!actionTarget) {
      return
    }

    setSelections([{ ...actionTarget.selection }])
    setActionTarget(null)
    setAskOpen(true)
    setPickMode(false)
    window.requestAnimationFrame(() => questionInputRef.current?.focus())
  }

  async function handleContinueAsTask() {
    if (continuingAsTask || questionHistory.length === 0) {
      return
    }

    setContinuingAsTask(true)
    setContinueTaskError('')
    try {
      const taskCardId = await onContinueAsTask(
        answerSelections,
        questionHistory,
        continuedTaskCardId,
      )
      setContinuedTaskCardId(taskCardId)
    } catch (continueError) {
      setContinueTaskError(
        continueError instanceof Error
          ? continueError.message
          : 'Marble could not continue this answer as a task.',
      )
    } finally {
      setContinuingAsTask(false)
    }
  }

  return (
    <section
      ref={widgetRootRef}
      style={CUSTOM_FEED_WIDGET_SURFACE_STYLE}
      className={`group/custom-feed-widget relative w-full overflow-visible transition ${CUSTOM_WIDGET_FRAME_CLASS_NAME} ${
        dragging ? 'brightness-[1.06]' : ''
      }`}
      data-testid="talk-custom-feed-widget"
      data-widget-id={config.id}
    >
      <div
        className={`${CUSTOM_WIDGET_HEADER_CLASS_NAME} touch-none select-none rounded-t-[17px] ${
          minimized ? 'rounded-b-[17px]' : 'border-b border-[color:var(--talk-widget-header-border)]'
        } ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        onPointerDown={onPointerDown}
        onDoubleClick={(event) => {
          event.preventDefault()
          if (!disabled) {
            onToggleMinimized()
          }
        }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <CustomWidgetConnectorIcon connection={primaryConnection} />
          <p className={CUSTOM_WIDGET_HEADER_TITLE_CLASS_NAME}>
            {config.name}
          </p>
          {warningMessage ? (
            <span
              role="img"
              tabIndex={0}
              aria-label={`${warningTitle}: ${warningMessage}`}
              className="shrink-0 text-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
              onPointerDown={(event) => event.stopPropagation()}
              onDoubleClick={(event) => event.stopPropagation()}
              onPointerEnter={(event) => setWarningAnchor(event.currentTarget)}
              onPointerLeave={() => setWarningAnchor(null)}
              onFocus={(event) => setWarningAnchor(event.currentTarget)}
              onBlur={() => setWarningAnchor(null)}
            >
              <TriangleAlert className="size-3.5" aria-hidden="true" />
            </span>
          ) : null}
          {warningMessage && warningAnchor?.isConnected ? (
            <TalkToolTooltip
              title={warningTitle}
              description={warningMessage}
              anchorElement={warningAnchor}
              placement="right"
            />
          ) : null}
          {minimized && resultEntryCount > 0 && !isMetricWidgetResult(result) ? (
            <span className="rounded-full bg-[color:var(--talk-foreground-inner-background)] px-2 py-0.5 text-[9px] font-semibold text-[color:var(--talk-widget-secondary-text)]">
              {result?.display === 'numbers'
                  ? numberValueCount
                  : resultEntryCount}
            </span>
          ) : null}
        </div>
        <div
          className="flex shrink-0 items-center gap-0.5"
          onDoubleClick={(event) => event.stopPropagation()}
        >
          <div ref={optionsMenuRootRef} className="relative">
            <button
              type="button"
              disabled={disabled}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation()
                setOptionsMenuOpen((current) => !current)
              }}
              className={`grid size-7 place-items-center rounded-full text-[color:var(--talk-widget-menu-text)] opacity-0 transition hover:bg-[color:var(--talk-tool-button-background-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:opacity-30 group-hover/custom-feed-widget:opacity-100 group-focus-within/custom-feed-widget:opacity-100 ${
                optionsMenuOpen
                  ? 'bg-[color:var(--talk-tool-button-background-hover)] text-[color:var(--talk-widget-heading-text)] opacity-100'
                  : ''
              }`}
              aria-label={`${config.name} options`}
              title={`${config.name} options`}
              aria-haspopup="menu"
              aria-expanded={optionsMenuOpen}
            >
              <EllipsisVertical className="size-4" />
            </button>
            {!disabled && optionsMenuOpen ? (
              <div
                role="menu"
                className="absolute right-0 top-8 z-40 w-40 rounded-2xl border border-[color:var(--talk-widget-border)] bg-[color:var(--talk-widget-background)] p-1.5 shadow-[0_16px_34px_var(--talk-foreground-shadow)]"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={loading || Boolean(providerSetupMessage)}
                  title={providerSetupMessage ?? undefined}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => runMenuAction(onRefresh)}
                  className={CUSTOM_FEED_WIDGET_MENU_ITEM_CLASS_NAME}
                >
                  {loading ? 'Refreshing...' : 'Refresh now'}
                </button>
                {onRefreshIntervalChange ? (
                  <label
                    className="block px-2.5 py-2 text-[11px] text-[color:var(--talk-widget-secondary-text)]"
                    onPointerDown={(event) => event.stopPropagation()}
                  >
                    Auto-refresh
                    <select
                      aria-label={`${config.name} auto-refresh interval`}
                      value={refreshIntervalMinutes}
                      onChange={(event) => onRefreshIntervalChange(Number(event.target.value))}
                      className="mt-1 block w-full rounded-lg border border-[color:var(--talk-widget-border)] bg-[color:var(--talk-widget-background)] px-1 py-1.5 text-[12px] text-[color:var(--talk-widget-body-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
                    >
                      {CUSTOM_WIDGET_REFRESH_INTERVAL_OPTIONS.map((option) => (
                        <option key={option.minutes} value={option.minutes}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => runMenuAction(onEdit)}
                  className={CUSTOM_FEED_WIDGET_MENU_ITEM_CLASS_NAME}
                >
                  Edit widget
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => runMenuAction(onToggleMinimized)}
                  className={CUSTOM_FEED_WIDGET_MENU_ITEM_CLASS_NAME}
                >
                  {minimized ? 'Expand widget' : 'Minimize'}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => runMenuAction(onRemove)}
                  className={`${CUSTOM_FEED_WIDGET_MENU_ITEM_CLASS_NAME} text-red-300 hover:text-red-200`}
                >
                  Remove widget
                </button>
              </div>
            ) : null}
          </div>
          {!minimized && resultEntryCount > 1 ? (
            <button
              type="button"
              disabled={listToggleDisabled}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation()
                onToggleExpanded()
              }}
              className="grid size-7 place-items-center rounded-full text-[color:var(--talk-widget-chevron-text)] transition hover:bg-[color:var(--talk-tool-button-background-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:opacity-30"
              aria-label={expanded ? 'Show less widget content' : 'Show more widget content'}
              title={expanded ? 'Show less' : 'Show more'}
            >
              {expanded ? (
                <ChevronUp className="size-4" />
              ) : (
                <ChevronDown className="size-4" />
              )}
            </button>
          ) : null}
        </div>
      </div>

      {!minimized && loading ? (
        <CustomWidgetLoading display={config.display} result={result} fields={loadingFields} expanded={expanded} />
      ) : !minimized && resultEntryCount === 0 ? (
        <div className="flex min-h-[156px] flex-col items-center justify-center px-8 text-center">
          <p className="text-sm font-semibold text-[color:var(--talk-widget-heading-text)]">
            {result
                ? isMetricWidgetResult(result)
                  ? 'No metrics available yet'
                  : result.display === 'numbers'
                    ? 'No values available yet'
                    : result.display === 'calendar'
                      ? 'No events available yet'
                      : 'No matching items yet'
                : isMetricWidgetDisplay(config.display)
                  ? 'Your metrics will appear here'
                  : config.display === 'numbers'
                    ? 'Your numbers will appear here'
                    : config.display === 'calendar'
                      ? 'Your schedule will appear here'
                      : 'Your feed will appear here'}
          </p>
          <p className="mt-1.5 text-[11px] leading-4 text-[color:var(--talk-widget-secondary-text)]">
            {warningMessage ||
              (result
                ? 'Refresh later or edit what this widget should look for.'
                : 'Add instructions and connections, then preview it.')}
          </p>
          {!providerSetupMessage && !loading && result === null && config.instructions.trim() ? (
            <button
              type="button"
              disabled={disabled}
              onClick={onRefresh}
              className="mt-4 rounded-full border border-[color:var(--talk-foreground-inner-border)] px-3.5 py-1.5 text-[11px] font-semibold text-[color:var(--talk-widget-heading-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] disabled:opacity-50"
            >
              Refresh now
            </button>
          ) : null}
        </div>
      ) : !minimized ? (
        <>
          {(!isMetricWidgetResult(result) || answer || asking || preview || loading) && (
          <div className="flex h-[34px] items-center justify-between px-4 text-[11px] font-medium text-[color:var(--talk-widget-secondary-text)]">
            {answer || asking ? (
              <div
                className="flex items-center gap-1 rounded-full bg-[color:var(--talk-foreground-inner-background)] p-0.5"
                role="tablist"
                aria-label={`${config.name} views`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!answerVisible}
                  onClick={() => setAnswerVisible(false)}
                  className={`rounded-full px-2 py-0.5 transition ${
                    !answerVisible
                      ? 'bg-[color:var(--talk-accent-soft)] text-[color:var(--talk-widget-heading-text)]'
                      : 'hover:text-[color:var(--talk-widget-heading-text)]'
                  }`}
                >
                  Live
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={answerVisible}
                  onClick={() => setAnswerVisible(true)}
                  className={`rounded-full px-2 py-0.5 transition ${
                    answerVisible
                      ? 'bg-[color:var(--talk-accent-soft)] text-[color:var(--talk-widget-heading-text)]'
                      : 'hover:text-[color:var(--talk-widget-heading-text)]'
                  }`}
                >
                  Answer
                </button>
              </div>
            ) : (
              <span>
                {preview
                  ? 'Preview'
                  : loading
                    ? 'Refreshing...'
                    : resultCountLabel}
              </span>
            )}
            {!isMetricWidgetResult(result) && <span>{updatedLabel}</span>}
          </div>
          )}
          <div className="overflow-hidden rounded-b-[17px]">
            {(answer || asking) && answerVisible ? (
            <div
              className={`relative overflow-y-auto px-4 py-4 [scrollbar-color:var(--talk-widget-control-text)_transparent] [scrollbar-width:thin] ${
                expanded
                  ? 'min-h-[180px] max-h-[300px]'
                  : result?.display === 'feed'
                    ? 'min-h-[100px] max-h-[156px]'
                    : 'min-h-[156px] max-h-[180px]'
              }`}
              role="tabpanel"
            >
              {!asking ? (
                <div className="absolute right-3 top-3 flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={continuingAsTask}
                    onClick={() => void handleContinueAsTask()}
                    className="grid size-6 place-items-center rounded-full text-[color:var(--talk-widget-control-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:cursor-wait disabled:opacity-45"
                    aria-label={
                      continuedTaskCardId ? 'Open continued task' : 'Continue as task'
                    }
                    title={continuedTaskCardId ? 'Open task' : 'Continue as task'}
                  >
                    <SquareArrowOutUpRight className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAnswer('')
                      setAnsweredQuestion('')
                      setAnswerContextLabel('')
                      setAnswerSelections([])
                      setAnswerVisible(false)
                      setQuestionHistory([])
                      setPendingQuestion('')
                      setSelections([])
                      setContinuedTaskCardId(null)
                      setContinueTaskError('')
                    }}
                    className="grid size-6 place-items-center rounded-full text-[color:var(--talk-widget-control-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
                    aria-label="Close widget answer"
                    title="Close answer"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ) : null}
              {!asking && answerContextLabel ? (
                <p className="mb-2 max-w-[250px] truncate text-[9px] font-semibold uppercase tracking-[0.12em] text-[color:var(--talk-widget-control-text)]">
                  About {answerContextLabel}
                </p>
              ) : null}
              <p className="mb-2 line-clamp-2 pr-14 text-[10px] font-semibold leading-4 text-[color:var(--talk-widget-secondary-text)]">
                {asking ? pendingQuestion : answeredQuestion}
              </p>
              <p className="whitespace-pre-wrap pr-14 text-[12px] leading-[18px] text-[color:var(--talk-widget-body-text)]">
                {asking ? 'Marble is looking into this...' : answer}
              </p>
              {continueTaskError ? (
                <p className="mt-2 pr-14 text-[10px] leading-4 text-[#ff9b9b]">
                  {continueTaskError}
                </p>
              ) : null}
            </div>
          ) : result ? (
            <CustomWidgetResultContent
              result={result}
              layout={config.layout}
              expanded={expanded}
              interaction={{
                selections: askOpen || pickMode ? selections : EMPTY_CUSTOM_WIDGET_SELECTIONS,
                selectionEnabled,
                actionEnabled,
                actionTargetSelection: actionTarget?.selection ?? null,
                disabled,
                onSelect: handleSelect,
                onOpenActions: handleOpenActions,
                onOpenUrl,
              }}
            />
                      ) : null}
            {isMetricWidgetResult(result) && (
              <div className="flex justify-end px-4 pb-3 text-[11px] font-medium text-[color:var(--talk-widget-secondary-text)]">
                <span>{updatedLabel}</span>
              </div>
            )}
          </div>
        </>
      ) : null}

      {!minimized && result && resultEntryCount > 0 && !disabled && !loading && !providerSetupMessage ? (
        <div
          className={`absolute left-4 right-4 top-[calc(100%-1px)] z-30 rounded-b-[16px] border border-t-0 border-[color:var(--talk-widget-border)] bg-[color:var(--talk-widget-background)] p-1.5 shadow-[0_12px_28px_var(--talk-foreground-shadow)] backdrop-blur-2xl transition-opacity duration-150 ease-out ${
            askOpen || asking
              ? 'pointer-events-auto opacity-100'
              : actionTarget
                ? 'pointer-events-none opacity-0'
              : 'pointer-events-none opacity-0 group-hover/custom-feed-widget:pointer-events-auto group-hover/custom-feed-widget:opacity-100 group-focus-within/custom-feed-widget:pointer-events-auto group-focus-within/custom-feed-widget:opacity-100'
          }`}
        >
          {selectedContexts.length > 0 ? (
            <div className="mb-1 flex max-h-24 flex-wrap gap-1 overflow-y-auto px-1 [scrollbar-color:var(--talk-widget-control-text)_transparent] [scrollbar-width:thin]">
              {selectedContexts.map(({ selection, label }) => (
                <span
                  key={getCustomWidgetSelectionKey(selection)}
                  className="flex min-w-0 max-w-full items-center gap-1 rounded-full bg-[color:var(--talk-accent-soft)] py-1 pl-2 pr-1 text-[9px] font-semibold text-[color:var(--talk-widget-heading-text)]"
                  title={label}
                >
                  <span className="truncate">{label}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelections((current) =>
                        current.filter(
                          (candidate) =>
                            !isSameCustomWidgetSelection(candidate, selection),
                        ),
                      )
                    }
                    className="grid size-4 shrink-0 place-items-center rounded-full transition hover:bg-[color:var(--talk-tool-button-background-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
                    aria-label={`Remove ${label} from selected widget context`}
                    title="Remove selected context"
                  >
                    <X className="size-2.5" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}
          <form
            onSubmit={(event) => void handleAskSubmit(event)}
            className="flex min-w-0 items-center gap-1.5"
          >
            <button
              type="button"
              disabled={asking}
              aria-pressed={pickMode}
              aria-label={
                pickMode
                  ? 'Finish picking from this widget'
                  : 'Pick something from this widget'
              }
              title={pickMode ? 'Finish picking' : 'Pick something from widget'}
              onClick={() => {
                onActivate()
                setAskOpen(true)
                if (pickMode) {
                  setPickMode(false)
                  questionInputRef.current?.focus()
                  return
                }
                setAnswerVisible(false)
                setPickMode(true)
              }}
              className={`grid size-8 shrink-0 place-items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:cursor-not-allowed disabled:opacity-40 ${
                pickMode
                  ? 'bg-[color:var(--talk-composer-send-background)] text-[color:var(--talk-composer-send-text)] shadow-[0_4px_12px_var(--talk-foreground-shadow)] ring-2 ring-inset ring-[color:var(--talk-accent-ring)]'
                  : 'text-[color:var(--talk-widget-control-text)] hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-widget-heading-text)]'
              }`}
            >
              <MousePointer2 className="size-3.5" />
            </button>
            <input
              ref={questionInputRef}
              value={question}
              disabled={asking}
              onChange={(event) => {
                setQuestion(event.target.value)
                setQuestionError('')
              }}
              onFocus={() => {
                onActivate()
                setAskOpen(true)
                setPickMode(false)
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Escape') {
                  return
                }
                event.preventDefault()
                setAskOpen(false)
                setPickMode(false)
                setSelections([])
                questionInputRef.current?.blur()
              }}
              placeholder={
                selectedContexts.length > 0
                  ? 'Ask about this...'
                  : 'Ask or do something...'
              }
              aria-label={`Ask Marble about ${config.name}`}
              className="h-8 min-w-0 flex-1 bg-transparent px-2 text-[11px] text-[color:var(--talk-widget-heading-text)] outline-none placeholder:text-[color:var(--talk-widget-control-text)] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={asking || !hasQuestion}
              className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] ${
                hasQuestion || asking
                  ? `bg-[color:var(--talk-composer-send-background)] text-[color:var(--talk-composer-send-text)] shadow-[0_4px_12px_var(--talk-foreground-shadow)] ${asking ? 'cursor-wait' : 'hover:brightness-90'}`
                  : 'cursor-not-allowed bg-[color:var(--talk-composer-send-disabled-background)] text-[color:var(--talk-composer-send-disabled-text)]'
              }`}
              aria-label={asking ? 'Marble is answering' : 'Ask Marble'}
              title={asking ? 'Answering...' : 'Ask Marble'}
            >
              {asking ? (
                <LoaderCircle className="size-3 animate-spin" />
              ) : (
                <ArrowUp className="size-3" strokeWidth={2.5} />
              )}
            </button>
          </form>
          {questionError ? (
            <p className="px-2 pb-1 pt-1.5 text-[9px] leading-3 text-red-200">
              {questionError}
            </p>
          ) : askOpen ? (
            <p className="px-2 pb-0.5 pt-1 text-[9px] text-[color:var(--talk-widget-control-text)]">
              {pickMode
                ? 'Click items or values to toggle them, then finish picking.'
                : answerVisible
                  ? 'Ask a follow-up or use the pointer to pick something.'
                  : 'Use the pointer to pick an item or value.'}
            </p>
          ) : null}
        </div>
      ) : null}
      {actionTarget ? (
        <div
          ref={flowerMenuRef}
          role="menu"
          aria-label="Suggested actions"
          className="pointer-events-none absolute z-50 size-0"
          style={{ left: actionTarget.anchorX, top: actionTarget.anchorY }}
        >
          {flowerActions.map((action, index) => {
            const position = getFlowerActionPosition(index, flowerActions.length)
            return (
              <button
                key={`${action.kind}:${action.label}`}
                type="button"
                role="menuitem"
                title={action.label}
                onClick={() => {
                  if (action.kind === 'compose') {
                    handleComposeAboutActionTarget()
                    return
                  }
                  void submitQuestion(
                    action.label,
                    [{ ...actionTarget.selection }],
                  )
                }}
                className="pointer-events-auto absolute left-0 top-0 w-max whitespace-nowrap rounded-full bg-[color:var(--talk-widget-heading-text)] px-3.5 py-2 text-center text-[11px] font-semibold leading-4 text-[color:var(--talk-widget-background)] shadow-[0_10px_28px_var(--talk-foreground-shadow)] outline-none transition-[transform,opacity,filter] hover:brightness-95 focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
                style={{
                  opacity: flowerBloomed ? 1 : 0,
                  transform: flowerBloomed
                    ? `${position.anchor} translate(${position.x}px, ${position.y}px) scale(1)`
                    : `${position.anchor} scale(0.72)`,
                  transitionDuration: '260ms',
                  transitionDelay: `${10 + index * 40}ms`,
                  transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)',
                }}
              >
                {action.label}
              </button>
            )
          })}
        </div>
      ) : null}
    </section>
  )
}
