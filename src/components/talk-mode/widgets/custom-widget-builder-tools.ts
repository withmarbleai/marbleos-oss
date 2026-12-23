import type { ToolGroup } from '../../apps-panel-model'
import { isCustomWidgetLayoutForDisplay } from './custom-widget-layouts.ts'
import type { CustomWidgetLoadingField } from './custom-widget-loading'

export function readWidgetPreviewFields(toolArguments: unknown, display: CustomWidgetDisplay): CustomWidgetLoadingField[] {
  const fields = (toolArguments as { fields?: unknown } | null)?.fields
  // Older builder threads can still call the preview tool without a plan.
  if (fields === undefined) return []
  const limit = display === 'bar-chart' ? 1 : display === 'line-charts' ? 6 : 36
  if (!Array.isArray(fields) || fields.length > limit) {
    throw new Error(`fields must contain at most ${limit} proposed widget fields.`)
  }
  return fields.map(field => {
    if (!field || typeof field !== 'object') throw new Error('Each field needs a label.')
    if (Object.keys(field).some(key => key !== 'label')) throw new Error('Preview fields contain labels only; the widget format controls presentation.')
    const label = readRequiredString(field.label, 'field label', 120)
    const chart = display === 'bar-chart' ? 'bar' : display === 'line-charts' ? 'line' : null
    return { label, chart }
  })
}

const CUSTOM_WIDGET_DISPLAYS = new Set<CustomWidgetDisplay>([
  'feed',
  'numbers',
  'numbers-grid',
  'bar-chart',
  'line-charts',
  'calendar',
])

export function getEditableWidgetDefinition(config: CustomFeedWidgetConfig) {
  return {
    name: config.name,
    instructions: config.instructions,
    connectionIds: [...config.connectionIds],
    display: config.display,
    layout: config.layout,
  }
}

function readRequiredString(
  value: unknown,
  field: string,
  maxLength: number,
) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${field} must be a non-empty string.`)
  }
  if (value.length > maxLength) {
    throw new Error(`${field} must be ${maxLength} characters or fewer.`)
  }
  return value
}

function readString(value: unknown, field: string, maxLength: number) {
  if (typeof value !== 'string') {
    throw new Error(`${field} must be a string.`)
  }
  if (value.length > maxLength) {
    throw new Error(`${field} must be ${maxLength} characters or fewer.`)
  }
  return value
}

export function replaceActiveWidgetDefinition(
  current: CustomFeedWidgetConfig,
  toolArguments: unknown,
  availableConnections: ToolGroup[],
) {
  if (!toolArguments || typeof toolArguments !== 'object') {
    throw new Error('replace_active_widget requires a widget object.')
  }

  const widget = (toolArguments as { widget?: unknown }).widget
  if (!widget || typeof widget !== 'object' || Array.isArray(widget)) {
    throw new Error('replace_active_widget requires a complete widget object.')
  }

  const definition = widget as Record<string, unknown>
  const name = readRequiredString(definition.name, 'name', 48)
  const instructions = readString(
    definition.instructions,
    'instructions',
    8_000,
  )
  const connectionIds = definition.connectionIds
  if (
    !Array.isArray(connectionIds) ||
    connectionIds.length > 20 ||
    !connectionIds.every(
      (connectionId) =>
        typeof connectionId === 'string' && Boolean(connectionId.trim()),
    )
  ) {
    throw new Error('connectionIds must contain at most 20 valid connection IDs.')
  }
  if (new Set(connectionIds).size !== connectionIds.length) {
    throw new Error('connectionIds must not contain duplicates.')
  }

  const availableConnectionIds = new Set(
    availableConnections.map((connection) => connection.id),
  )
  const unavailableConnectionId = connectionIds.find(
    (connectionId) => !availableConnectionIds.has(connectionId),
  )
  if (unavailableConnectionId) {
    throw new Error(
      `Connection ${unavailableConnectionId} is not available in this workspace.`,
    )
  }

  if (
    typeof definition.display !== 'string' ||
    !CUSTOM_WIDGET_DISPLAYS.has(definition.display as CustomWidgetDisplay)
  ) {
    throw new Error('display must be feed, numbers, numbers-grid, bar-chart, line-charts, or calendar.')
  }
  const display = definition.display as CustomWidgetDisplay
  if (!isCustomWidgetLayoutForDisplay(display, definition.layout)) {
    throw new Error(`layout is not valid for the ${display} display.`)
  }

  return {
    ...current,
    name,
    instructions,
    connectionIds: [...connectionIds],
    display,
    layout: definition.layout,
  }
}

export function buildActiveWidgetPreviewToolResponse(
  execution: CustomWidgetExecutionResult,
): {
  success: boolean
  contentItems: DynamicToolContentItem[]
} {
  return {
    success: execution.result !== null,
    contentItems: [
      { type: 'inputText', text: execution.assistantMessage },
    ],
  }
}

export function getVisibleWidgetCaptureRect(
  rect: Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom' | 'width' | 'height'>,
  viewport: { width: number; height: number },
): Omit<CustomWidgetPreviewCaptureInput, 'runId'> {
  const values = [
    rect.left,
    rect.top,
    rect.right,
    rect.bottom,
    rect.width,
    rect.height,
    viewport.width,
    viewport.height,
  ]
  if (!values.every(Number.isFinite) || rect.width <= 0 || rect.height <= 0) {
    throw new Error('The widget preview does not have a visible rectangle.')
  }
  if (
    rect.left < 0 ||
    rect.top < 0 ||
    rect.right > viewport.width ||
    rect.bottom > viewport.height
  ) {
    throw new Error(
      'The full widget preview must be visible before it can be inspected.',
    )
  }

  const x = Math.floor(rect.left)
  const y = Math.floor(rect.top)
  return {
    x,
    y,
    width: Math.ceil(rect.right) - x,
    height: Math.ceil(rect.bottom) - y,
  }
}
