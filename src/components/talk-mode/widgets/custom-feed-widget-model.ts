import { createCustomWidgetRefreshState } from '../../../../shared/custom-widget-refresh.js'
import { CustomMetricGroupSchema, CUSTOM_METRIC_FORMAT_SCHEMAS } from '../../../../shared/custom-widget-metrics.js'
import { migrateLegacyCustomChartResult } from '../../../../shared/custom-widget-chart.js'
import {
  TALK_CUSTOM_FEED_WIDGET_INITIAL_TOP_PX,
  TALK_CUSTOM_FEED_WIDGET_INSET_PX,
} from './custom-feed-widget-layout'
import {
  getDefaultCustomWidgetLayout,
  isCustomWidgetLayoutForDisplay,
} from './custom-widget-layouts'
import {
  hasCurrentCustomWidgetSuggestedActions,
  migrateCustomWidgetSuggestedActions,
} from '../../../../shared/custom-widget-actions.js'
import { DEFAULT_TALK_MODE_BOARD_ID } from '../../../../shared/talk-mode-boards.js'
import {
  getTalkCustomWidgetTemplate,
  TALK_REDDIT_FEED_CONNECTION_ID,
  type TalkCustomWidgetTemplate,
} from './custom-feed-widget-templates'

const TALK_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX =
  'marbleos:talk:custom-feed-widgets:v7:'
const LEGACY_V6_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX =
  'marbleos:talk:custom-feed-widgets:v6:'
const LEGACY_V5_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX =
  'marbleos:talk:custom-feed-widgets:v5:'
const LEGACY_V4_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX =
  'marbleos:talk:custom-feed-widgets:v4:'
const LEGACY_V3_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX =
  'marbleos:talk:custom-feed-widgets:v3:'
const LEGACY_V2_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX =
  'marbleos:talk:custom-feed-widgets:v2:'
const LEGACY_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX =
  'marbleos:talk:custom-feed-widgets:v1:'
const LEGACY_REDDIT_WIDGET_RESULT_STORAGE_KEY_PREFIX =
  'marbleos:talk:reddit-widget-result:v1:'
const LEGACY_REDDIT_WIDGET_CONFIG_STORAGE_KEY_PREFIX =
  'marbleos:talk:reddit-widget-config:v1:'

const LEGACY_REDDIT_WIDGET_ID = 'starter-reddit-feed'

type LegacyRedditPost = {
  subreddit: string
  title: string
  url: string
  createdAt: string | null
  score: number | null
  commentCount: number | null
}

function isNonNegativeNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function isStoredMetric(value: unknown): value is CustomFeedMetric {
  if (!value || typeof value !== 'object') {
    return false
  }

  const metric = value as Record<string, unknown>
  return (
    ['score', 'comments', 'likes', 'replies', 'views', 'other'].includes(
      String(metric.kind),
    ) &&
    typeof metric.label === 'string' &&
    metric.label.trim().length > 0 &&
    isNonNegativeNumber(metric.value)
  )
}

function isStoredSuggestedActions(value: unknown): value is string[] {
  return hasCurrentCustomWidgetSuggestedActions(value)
}

function isStoredFeedItem(value: unknown): value is CustomFeedItem {
  if (!value || typeof value !== 'object') {
    return false
  }

  const item = value as Record<string, unknown>
  return (
    typeof item.source === 'string' &&
    item.source.trim().length > 0 &&
    typeof item.title === 'string' &&
    item.title.trim().length > 0 &&
    (item.summary === null || typeof item.summary === 'string') &&
    (item.url === null || typeof item.url === 'string') &&
    (item.publishedAt === null || typeof item.publishedAt === 'string') &&
    Array.isArray(item.metrics) &&
    item.metrics.length <= 4 &&
    item.metrics.every(isStoredMetric) &&
    isStoredSuggestedActions(item.actions)
  )
}

function isStoredNumbersValue(value: unknown): value is CustomNumbersValue {
  if (!value || typeof value !== 'object') {
    return false
  }

  const numberValue = value as Record<string, unknown>
  return (
    typeof numberValue.label === 'string' &&
    numberValue.label.trim().length > 0 &&
    typeof numberValue.value === 'string' &&
    numberValue.value.trim().length > 0 &&
    isStoredSuggestedActions(numberValue.actions)
  )
}

function isStoredNumbersGroup(value: unknown): value is CustomNumbersGroup {
  if (!value || typeof value !== 'object') {
    return false
  }

  const group = value as Record<string, unknown>
  return (
    (group.title === null || typeof group.title === 'string') &&
    Array.isArray(group.values) &&
    group.values.length >= 1 &&
    group.values.length <= 8 &&
    group.values.every(isStoredNumbersValue)
  )
}

function isStoredMetricGroup(value: unknown): value is CustomMetricGroup {
  return CustomMetricGroupSchema.safeParse(value).success
}

function isStoredCalendarEvent(value: unknown): value is CustomCalendarEvent {
  if (!value || typeof value !== 'object') {
    return false
  }

  const event = value as Record<string, unknown>
  return (
    typeof event.title === 'string' &&
    event.title.trim().length > 0 &&
    typeof event.startsAt === 'string' &&
    event.startsAt.trim().length > 0 &&
    (event.endsAt === null || typeof event.endsAt === 'string') &&
    typeof event.allDay === 'boolean' &&
    (event.location === null || typeof event.location === 'string') &&
    (event.description === null || typeof event.description === 'string') &&
    (event.url === null || typeof event.url === 'string') &&
    isStoredSuggestedActions(event.actions)
  )
}

function hasStoredConfigFields(value: unknown) {
  if (!value || typeof value !== 'object') {
    return false
  }

  const config = value as Record<string, unknown>
  return (
    typeof config.id === 'string' &&
    config.id.trim().length > 0 &&
    (config.templateId === null || typeof config.templateId === 'string') &&
    typeof config.name === 'string' &&
    config.name.trim().length > 0 &&
    typeof config.instructions === 'string' &&
    config.instructions.trim().length > 0 &&
    Array.isArray(config.connectionIds) &&
    config.connectionIds.length > 0 &&
    config.connectionIds.every(
      (connectionId) => typeof connectionId === 'string',
    ) &&
    ['feed', 'numbers', 'metrics', 'numbers-grid', 'bar-chart', 'line-charts', 'calendar'].includes(String(config.display))
  )
}

function isStoredConfig(value: unknown): value is CustomFeedWidgetConfig {
  if (!hasStoredConfigFields(value)) {
    return false
  }

  const config = value as Record<string, unknown>
  return isCustomWidgetLayoutForDisplay(
    config.display as CustomWidgetDisplay,
    config.layout,
  )
}

function isStoredConfigWithoutLayout(value: unknown) {
  return (
    hasStoredConfigFields(value) &&
    !Object.prototype.hasOwnProperty.call(value, 'layout')
  )
}

function isStoredResult(value: unknown): value is CustomWidgetResult {
  if (!value || typeof value !== 'object') {
    return false
  }

  const result = value as Record<string, unknown>
  if (typeof result.updatedAt !== 'string') {
    return false
  }

  if (result.display === 'feed') {
    return (
      Array.isArray(result.items) &&
      result.items.every(isStoredFeedItem)
    )
  }

  if (result.display === 'numbers-grid' || result.display === 'bar-chart' || result.display === 'line-charts') {
    const payload = { ...result }
    delete payload.display
    delete payload.updatedAt
    return CUSTOM_METRIC_FORMAT_SCHEMAS[result.display].safeParse(payload).success
  }
  if (result.display === 'metrics') {
    return (
      Array.isArray(result.groups) &&
      result.groups.length <= 6 &&
      result.groups.every(isStoredMetricGroup)
    )
  }

  if (result.display === 'calendar') {
    return (
      Array.isArray(result.events) &&
      result.events.length <= 20 &&
      result.events.every(isStoredCalendarEvent)
    )
  }

  return (
    result.display === 'numbers' &&
    Array.isArray(result.groups) &&
    result.groups.length <= 10 &&
    result.groups.every(isStoredNumbersGroup)
  )
}

function isStoredPosition(value: unknown): value is CustomFeedWidgetPosition {
  if (!value || typeof value !== 'object') {
    return false
  }

  const position = value as Record<string, unknown>
  return isNonNegativeNumber(position.x) && isNonNegativeNumber(position.y)
}

function hasStoredInstanceFields(value: unknown) {
  if (!value || typeof value !== 'object') {
    return false
  }

  const instance = value as Record<string, unknown>
  return (
    isStoredConfig(instance.config) &&
    (instance.result === null || isStoredResult(instance.result)) &&
    isStoredPosition(instance.position)
  )
}

function hasStoredLegacyInstanceFields(value: unknown) {
  if (!value || typeof value !== 'object') {
    return false
  }

  const instance = value as Record<string, unknown>
  return (
    (isStoredConfig(instance.config) ||
      isStoredConfigWithoutLayout(instance.config)) &&
    (instance.result === null || isStoredResult(instance.result)) &&
    isStoredPosition(instance.position)
  )
}

function addDefaultLayoutToStoredConfig(config: unknown) {
  if (!isStoredConfigWithoutLayout(config)) {
    return config
  }

  const storedConfig = config as Record<string, unknown>
  return {
    ...storedConfig,
    layout: getDefaultCustomWidgetLayout(
      storedConfig.display as CustomWidgetDisplay,
    ),
  }
}

function isStoredInstanceWithoutLayout(value: unknown) {
  if (!value || typeof value !== 'object') {
    return false
  }

  const instance = value as Record<string, unknown>
  return (
    isStoredConfigWithoutLayout(instance.config) &&
    (instance.result === null || isStoredResult(instance.result)) &&
    isStoredPosition(instance.position) &&
    typeof instance.boardId === 'string' &&
    instance.boardId.trim().length > 0 &&
    typeof instance.minimized === 'boolean'
  )
}

function isStoredInstance(value: unknown): value is CustomFeedWidgetInstance {
  if (!hasStoredInstanceFields(value)) {
    return false
  }

  const instance = value as Record<string, unknown>
  return (
    typeof instance.boardId === 'string' &&
    instance.boardId.trim().length > 0 &&
    typeof instance.minimized === 'boolean'
  )
}

function isStoredV5Instance(value: unknown) {
  if (!hasStoredLegacyInstanceFields(value)) {
    return false
  }

  const instance = value as Record<string, unknown>
  return (
    typeof instance.boardId === 'string' &&
    instance.boardId.trim().length > 0 &&
    !Object.prototype.hasOwnProperty.call(instance, 'minimized')
  )
}

function isStoredV6Instance(value: unknown) {
  if (!hasStoredLegacyInstanceFields(value)) {
    return false
  }

  const instance = value as Record<string, unknown>
  return (
    typeof instance.boardId === 'string' &&
    instance.boardId.trim().length > 0 &&
    (!Object.prototype.hasOwnProperty.call(instance, 'minimized') ||
      typeof instance.minimized === 'boolean')
  )
}

function isStoredInstanceWithoutBoardId(value: unknown) {
  return (
    hasStoredLegacyInstanceFields(value) &&
    !Object.prototype.hasOwnProperty.call(value, 'boardId')
  )
}

function migrateMissingStoredWidgetBoardIds(
  values: unknown[],
): CustomFeedWidgetInstance[] | null {
  if (
    !values.every(
      (value) =>
        isStoredInstance(value) || isStoredInstanceWithoutBoardId(value),
    )
  ) {
    return null
  }

  const migratedValues: unknown[] = values.map((value) =>
    isStoredInstance(value)
      ? value
      : {
          ...(value as Record<string, unknown>),
          config: addDefaultLayoutToStoredConfig(
            (value as Record<string, unknown>).config,
          ),
          boardId: DEFAULT_TALK_MODE_BOARD_ID,
        },
  )
  return migratedValues.every(isStoredInstance) ? migratedValues : null
}

function migrateStoredWidgetSuggestedActions(
  values: unknown[],
): CustomFeedWidgetInstance[] | null {
  const migratedValues: unknown[] = values.map((value) => {
    if (!value || typeof value !== 'object') {
      return value
    }
    const instance = value as Record<string, unknown>
    return {
      ...instance,
      result: migrateCustomWidgetSuggestedActions(instance.result),
    }
  })
  return migratedValues.every(isStoredInstance) ? migratedValues : null
}

function migrateMissingStoredWidgetLayouts(
  values: unknown[],
): CustomFeedWidgetInstance[] | null {
  if (!values.every(isStoredInstanceWithoutLayout)) {
    return null
  }

  const migratedValues: unknown[] = values.map((value) => {
    const instance = value as Record<string, unknown>
    const config = instance.config as Record<string, unknown>
    return {
      ...instance,
      config: {
        ...config,
        layout: getDefaultCustomWidgetLayout(
          config.display as CustomWidgetDisplay,
        ),
      },
    }
  })
  return migratedValues.every(isStoredInstance) ? migratedValues : null
}

function getStorageKey(workspaceRoot: string) {
  return `${TALK_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX}${workspaceRoot}`
}

function getLegacyStorageKey(prefix: string, workspaceRoot: string) {
  return `${prefix}${workspaceRoot}`
}

function getDefaultPosition(): CustomFeedWidgetPosition {
  return {
    x: TALK_CUSTOM_FEED_WIDGET_INSET_PX,
    y: TALK_CUSTOM_FEED_WIDGET_INITIAL_TOP_PX,
  }
}

function createLegacyRedditWidget(): CustomFeedWidgetInstance {
  const template = getTalkCustomWidgetTemplate('reddit-discussions')
  if (!template) {
    throw new Error('The Reddit widget template is missing.')
  }

  return {
    boardId: DEFAULT_TALK_MODE_BOARD_ID,
    minimized: false,
    refreshState: createCustomWidgetRefreshState(),
    config: {
      id: LEGACY_REDDIT_WIDGET_ID,
      templateId: template.id,
      name: 'Reddit',
      instructions: template.instructions,
      connectionIds: [TALK_REDDIT_FEED_CONNECTION_ID],
      display: template.display,
      layout: template.layout,
    },
    result: null,
    position: getDefaultPosition(),
  }
}

export function removeTalkHardcodedWidgets(
  widgets: CustomFeedWidgetInstance[],
): CustomFeedWidgetInstance[] {
  return widgets.filter((widget) => {
    if (widget.config.id === 'fund-nation-funder-matches-demo') {
      return false
    }
    if (widget.config.id !== LEGACY_REDDIT_WIDGET_ID || widget.result !== null) {
      return true
    }

    // Preserve starters that the user has turned into their own widget.
    const legacyConfig = createLegacyRedditWidget().config
    return (
      widget.config.name !== legacyConfig.name ||
      widget.config.templateId !== legacyConfig.templateId ||
      widget.config.layout !== legacyConfig.layout ||
      !sameCustomWidgetDataRequest(widget.config, legacyConfig)
    )
  })
}

export function createTalkCustomFeedWidgetFromTemplate(
  template: TalkCustomWidgetTemplate,
  connectionIds: string[],
  id: string,
  position: CustomFeedWidgetPosition,
  boardId: string,
): CustomFeedWidgetInstance {
  return {
    boardId,
    minimized: false,
    refreshState: createCustomWidgetRefreshState(),
    config: {
      id,
      templateId: template.id,
      name: template.name,
      instructions: template.instructions,
      connectionIds: [...connectionIds],
      display: template.display,
      layout: template.layout,
    },
    result: null,
    position,
  }
}

export function createTalkCustomFeedWidgetFromRecommendation(
  recommendation: CustomWidgetRecommendation,
  connectionIds: string[],
  id: string,
  position: CustomFeedWidgetPosition,
  boardId: string,
): CustomFeedWidgetInstance {
  return {
    boardId,
    minimized: false,
    refreshState: createCustomWidgetRefreshState(),
    config: {
      id,
      templateId: null,
      name: recommendation.name,
      instructions: recommendation.instructions,
      connectionIds: [...connectionIds],
      display: recommendation.display,
      layout: getDefaultCustomWidgetLayout(recommendation.display),
    },
    result: null,
    position,
  }
}

export function createTalkBlankCustomFeedWidget(
  id: string,
  position: CustomFeedWidgetPosition,
  boardId: string,
): CustomFeedWidgetInstance {
  return {
    boardId,
    minimized: false,
    refreshState: createCustomWidgetRefreshState(),
    config: {
      id,
      templateId: null,
      name: 'New widget',
      instructions: '',
      connectionIds: [],
      display: 'feed',
      layout: getDefaultCustomWidgetLayout('feed'),
    },
    result: null,
    position,
  }
}

function isLegacyConfig(value: unknown) {
  if (!value || typeof value !== 'object') {
    return false
  }

  const config = value as Record<string, unknown>
  return (
    typeof config.name === 'string' &&
    typeof config.instructions === 'string' &&
    Array.isArray(config.connectionIds) &&
    config.connectionIds.every(
      (connectionId) => typeof connectionId === 'string',
    )
  )
}

function isLegacyPost(value: unknown): value is LegacyRedditPost {
  if (!value || typeof value !== 'object') {
    return false
  }

  const post = value as Record<string, unknown>
  return (
    typeof post.subreddit === 'string' &&
    typeof post.title === 'string' &&
    typeof post.url === 'string' &&
    (post.createdAt === null || typeof post.createdAt === 'string') &&
    (post.score === null || isNonNegativeNumber(post.score)) &&
    (post.commentCount === null || isNonNegativeNumber(post.commentCount))
  )
}

function loadLegacyWidget(
  storage: Pick<Storage, 'getItem'>,
  workspaceRoot: string,
): CustomFeedWidgetInstance | null {
  const configValue = storage.getItem(
    getLegacyStorageKey(
      LEGACY_REDDIT_WIDGET_CONFIG_STORAGE_KEY_PREFIX,
      workspaceRoot,
    ),
  )
  const resultValue = storage.getItem(
    getLegacyStorageKey(
      LEGACY_REDDIT_WIDGET_RESULT_STORAGE_KEY_PREFIX,
      workspaceRoot,
    ),
  )
  if (configValue === null && resultValue === null) {
    return null
  }

  const defaultWidget = createLegacyRedditWidget()
  const parsedConfig: unknown = configValue === null ? null : JSON.parse(configValue)
  if (parsedConfig !== null && !isLegacyConfig(parsedConfig)) {
    throw new Error('Stored Reddit widget settings must use the expected fields.')
  }

  const legacyConfig = parsedConfig as {
    name: string
    instructions: string
    connectionIds: string[]
  } | null
  const parsedResult: unknown = resultValue === null ? null : JSON.parse(resultValue)
  let result: CustomFeedWidgetResult | null = null
  if (parsedResult !== null) {
    if (!parsedResult || typeof parsedResult !== 'object') {
      throw new Error('Stored Reddit widget data must be an object.')
    }

    const legacyResult = parsedResult as Record<string, unknown>
    if (
      typeof legacyResult.updatedAt !== 'string' ||
      !Array.isArray(legacyResult.posts) ||
      legacyResult.posts.length > 15 ||
      !legacyResult.posts.every(isLegacyPost)
    ) {
      throw new Error('Stored Reddit widget data must use the expected fields.')
    }

    result = {
      display: 'feed',
      updatedAt: legacyResult.updatedAt,
      items: legacyResult.posts.map((post) => ({
        source: `r/${post.subreddit}`,
        title: post.title,
        summary: null,
        url: post.url,
        publishedAt: post.createdAt,
        actions: [],
        metrics: [
          ...(post.score === null
            ? []
            : [{ kind: 'score' as const, label: 'Upvotes', value: post.score }]),
          ...(post.commentCount === null
            ? []
            : [
                {
                  kind: 'comments' as const,
                  label: 'Comments',
                  value: post.commentCount,
                },
              ]),
        ],
      })),
    }
  }

  return {
    boardId: defaultWidget.boardId,
    minimized: false,
    refreshState: createCustomWidgetRefreshState(),
    config: {
      ...defaultWidget.config,
      ...(legacyConfig ?? {}),
    },
    result,
    position: defaultWidget.position,
  }
}

function loadLegacyCustomFeedWidgets(
  storage: Pick<Storage, 'getItem'>,
  workspaceRoot: string,
): CustomFeedWidgetInstance[] | null {
  const storedValue = storage.getItem(
    getLegacyStorageKey(
      LEGACY_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX,
      workspaceRoot,
    ),
  )
  if (storedValue === null) {
    return null
  }

  const parsedValue: unknown = JSON.parse(storedValue)
  if (!Array.isArray(parsedValue)) {
    throw new Error('Stored custom feed widgets must use the expected fields.')
  }

  const migratedValue = migrateLegacyFeedWidgetValues(parsedValue)
  if (!migratedValue) {
    throw new Error('Stored custom feed widgets must use the expected fields.')
  }

  return migratedValue
}

function migrateLegacyFeedWidgetValues(
  values: unknown[],
): CustomFeedWidgetInstance[] | null {
  const knownLegacyShape = values.every((value) => {
    if (!value || typeof value !== 'object') {
      return false
    }
    const instance = value as Record<string, unknown>
    const config = instance.config
    const result = instance.result
    return (
      !Object.prototype.hasOwnProperty.call(instance, 'boardId') &&
      Boolean(config && typeof config === 'object') &&
      !Object.prototype.hasOwnProperty.call(config, 'display') &&
      (result === null ||
        (typeof result === 'object' &&
          (!Object.prototype.hasOwnProperty.call(result, 'display') ||
            (result as Record<string, unknown>).display === 'feed')))
    )
  })
  if (!knownLegacyShape) {
    return null
  }

  const migratedValues: unknown[] = values.map((value) => {
    const instance = value as Record<string, unknown>
    const config = instance.config as Record<string, unknown>
    const result = instance.result
    return {
      ...instance,
      boardId: DEFAULT_TALK_MODE_BOARD_ID,
      minimized: false,
      refreshState: createCustomWidgetRefreshState(),
      config: {
        ...config,
        display: 'feed',
        layout: getDefaultCustomWidgetLayout('feed'),
      },
      result:
        result && typeof result === 'object'
          ? migrateCustomWidgetSuggestedActions({
              ...result,
              display: 'feed',
            })
          : result,
    }
  })
  return migratedValues.every(isStoredInstance) ? migratedValues : null
}

function loadV2CustomFeedWidgets(
  storage: Pick<Storage, 'getItem'>,
  workspaceRoot: string,
): CustomFeedWidgetInstance[] | null {
  const storedValue = storage.getItem(
    getLegacyStorageKey(
      LEGACY_V2_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX,
      workspaceRoot,
    ),
  )
  if (storedValue === null) {
    return null
  }

  const parsedValue: unknown = JSON.parse(storedValue)
  if (!Array.isArray(parsedValue)) {
    throw new Error('Stored custom widgets must use the expected fields.')
  }
  const migratedValue: unknown[] = parsedValue.map((value) => ({
    ...(value as Record<string, unknown>),
    config: addDefaultLayoutToStoredConfig(
      (value as Record<string, unknown>).config,
    ),
    boardId: DEFAULT_TALK_MODE_BOARD_ID,
    minimized: false,
    refreshState: createCustomWidgetRefreshState(),
    result: migrateCustomWidgetSuggestedActions(
      (value as Record<string, unknown>).result,
    ),
  }))
  if (!migratedValue.every(isStoredInstance)) {
    throw new Error('Stored custom widgets must use the expected fields.')
  }
  return migratedValue
}

function loadCustomFeedWidgetsWithActionMigration(
  storage: Pick<Storage, 'getItem'>,
  workspaceRoot: string,
  storageKeyPrefix: string,
): CustomFeedWidgetInstance[] | null {
  const storedValue = storage.getItem(
    getLegacyStorageKey(storageKeyPrefix, workspaceRoot),
  )
  if (storedValue === null) {
    return null
  }

  const parsedValue: unknown = JSON.parse(storedValue)
  if (!Array.isArray(parsedValue)) {
    throw new Error('Stored custom widgets must use the expected fields.')
  }
  const migratedValue = migrateStoredWidgetSuggestedActions(
    parsedValue.map((value) => ({
      ...(value as Record<string, unknown>),
      config: addDefaultLayoutToStoredConfig(
        (value as Record<string, unknown>).config,
      ),
      minimized: false,
      refreshState: createCustomWidgetRefreshState(),
    })),
  )
  if (!migratedValue) {
    throw new Error('Stored custom widgets must use the expected fields.')
  }
  return migratedValue
}

function loadV5CustomFeedWidgets(
  storage: Pick<Storage, 'getItem'>,
  workspaceRoot: string,
): CustomFeedWidgetInstance[] | null {
  const storedValue = storage.getItem(
    getLegacyStorageKey(
      LEGACY_V5_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX,
      workspaceRoot,
    ),
  )
  if (storedValue === null) {
    return null
  }

  const parsedValue: unknown = JSON.parse(storedValue)
  if (!Array.isArray(parsedValue) || !parsedValue.every(isStoredV5Instance)) {
    throw new Error('Stored custom widgets must use the expected fields.')
  }

  const migratedValue: unknown[] = parsedValue.map((value) => ({
    ...(value as Record<string, unknown>),
    config: addDefaultLayoutToStoredConfig(
      (value as Record<string, unknown>).config,
    ),
    minimized: false,
    refreshState: createCustomWidgetRefreshState(),
  }))
  if (!migratedValue.every(isStoredInstance)) {
    throw new Error('Stored custom widgets must use the expected fields.')
  }
  return migratedValue
}

function loadV6CustomFeedWidgets(
  storage: Pick<Storage, 'getItem'>,
  workspaceRoot: string,
): CustomFeedWidgetInstance[] | null {
  const storedValue = storage.getItem(
    getLegacyStorageKey(
      LEGACY_V6_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX,
      workspaceRoot,
    ),
  )
  if (storedValue === null) {
    return null
  }

  const parsedValue: unknown = JSON.parse(storedValue)
  if (!Array.isArray(parsedValue) || !parsedValue.every(isStoredV6Instance)) {
    throw new Error('Stored custom widgets must use the expected fields.')
  }

  const migratedValue: unknown[] = parsedValue.map((value) => {
    const instance = value as Record<string, unknown>
    return {
      ...instance,
      config: addDefaultLayoutToStoredConfig(instance.config),
      minimized:
        typeof instance.minimized === 'boolean' ? instance.minimized : false,
    }
  })
  if (!migratedValue.every(isStoredInstance)) {
    throw new Error('Stored custom widgets must use the expected fields.')
  }
  return migratedValue
}

function migrateStoredDailyChart(value: unknown): unknown {
  if (!value || typeof value !== 'object' || !('config' in value)) return value
  const config = value.config
  if (!config || typeof config !== 'object' || !('display' in config) || config.display !== 'chart') return value
  if (!('layout' in config) || config.layout !== 'chart-daily-bars' || !('result' in value)) {
    throw new Error('Stored daily charts must use the expected fields.')
  }
  return {
    ...value,
    config: { ...config, display: 'metrics', layout: 'metrics-grid' },
    result: value.result === null ? null : migrateLegacyCustomChartResult(value.result),
  }
}

export function loadTalkCustomFeedWidgets(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  workspaceRoot: string,
): CustomFeedWidgetInstance[] {
  return loadStoredTalkCustomFeedWidgets(storage, workspaceRoot).map((widget) => ({
    ...widget,
    refreshState: createCustomWidgetRefreshState(widget.result?.updatedAt ?? null),
  }))
}

function loadStoredTalkCustomFeedWidgets(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  workspaceRoot: string,
): CustomFeedWidgetInstance[] {
  const storedValue = storage.getItem(getStorageKey(workspaceRoot))
  if (storedValue === null) {
    const v6CustomFeedWidgets = loadV6CustomFeedWidgets(storage, workspaceRoot)
    if (v6CustomFeedWidgets) {
      saveTalkCustomFeedWidgets(storage, workspaceRoot, v6CustomFeedWidgets)
      return v6CustomFeedWidgets
    }
    const v5CustomFeedWidgets = loadV5CustomFeedWidgets(storage, workspaceRoot)
    if (v5CustomFeedWidgets) {
      saveTalkCustomFeedWidgets(storage, workspaceRoot, v5CustomFeedWidgets)
      return v5CustomFeedWidgets
    }
    const v4CustomFeedWidgets = loadCustomFeedWidgetsWithActionMigration(
      storage,
      workspaceRoot,
      LEGACY_V4_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX,
    )
    if (v4CustomFeedWidgets) {
      saveTalkCustomFeedWidgets(storage, workspaceRoot, v4CustomFeedWidgets)
      return v4CustomFeedWidgets
    }
    const v3CustomFeedWidgets = loadCustomFeedWidgetsWithActionMigration(
      storage,
      workspaceRoot,
      LEGACY_V3_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX,
    )
    if (v3CustomFeedWidgets) {
      saveTalkCustomFeedWidgets(storage, workspaceRoot, v3CustomFeedWidgets)
      return v3CustomFeedWidgets
    }
    const v2CustomFeedWidgets = loadV2CustomFeedWidgets(storage, workspaceRoot)
    if (v2CustomFeedWidgets) {
      saveTalkCustomFeedWidgets(storage, workspaceRoot, v2CustomFeedWidgets)
      return v2CustomFeedWidgets
    }
    const legacyCustomFeedWidgets = loadLegacyCustomFeedWidgets(
      storage,
      workspaceRoot,
    )
    if (legacyCustomFeedWidgets) {
      return legacyCustomFeedWidgets
    }

    const legacyWidget = loadLegacyWidget(storage, workspaceRoot)
    return legacyWidget ? [legacyWidget] : []
  }

  const parsedValue: unknown = JSON.parse(storedValue)
  if (!Array.isArray(parsedValue)) {
    throw new Error('Stored custom feed widgets must use the expected fields.')
  }
  const importedValue = parsedValue.map(migrateStoredDailyChart)
  const chartsMigrated = importedValue.some((value, index) => value !== parsedValue[index])
  const currentWidgets = importedValue.every(isStoredInstance)
    ? importedValue
    : null
  const widgets =
    currentWidgets ??
    migrateMissingStoredWidgetLayouts(importedValue) ??
    migrateStoredWidgetSuggestedActions(importedValue) ??
    migrateMissingStoredWidgetBoardIds(importedValue) ??
    migrateLegacyFeedWidgetValues(importedValue)
  if (!widgets) {
    throw new Error('Stored custom feed widgets must use the expected fields.')
  }
  const ids = widgets.map((instance) => instance.config.id)
  if (new Set(ids).size !== ids.length) {
    throw new Error('Stored custom feed widget IDs must be unique.')
  }
  if (!currentWidgets || chartsMigrated) {
    saveTalkCustomFeedWidgets(storage, workspaceRoot, widgets)
  }

  return widgets
}

export function clearTalkCustomFeedWidgetLocalStorage(
  storage: Pick<Storage, 'removeItem'>,
  workspaceRoot: string,
) {
  for (const prefix of [
    TALK_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX,
    LEGACY_V6_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX,
    LEGACY_V5_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX,
    LEGACY_V4_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX,
    LEGACY_V3_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX,
    LEGACY_V2_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX,
    LEGACY_CUSTOM_FEED_WIDGET_STORAGE_KEY_PREFIX,
    LEGACY_REDDIT_WIDGET_RESULT_STORAGE_KEY_PREFIX,
    LEGACY_REDDIT_WIDGET_CONFIG_STORAGE_KEY_PREFIX,
  ]) {
    storage.removeItem(getLegacyStorageKey(prefix, workspaceRoot))
  }
}

export function saveTalkCustomFeedWidgets(
  storage: Pick<Storage, 'setItem'>,
  workspaceRoot: string,
  widgets: CustomFeedWidgetInstance[],
) {
  storage.setItem(getStorageKey(workspaceRoot), JSON.stringify(widgets))
}

export function sameCustomWidgetDataRequest(
  first: CustomFeedWidgetConfig,
  second: CustomFeedWidgetConfig | null,
) {
  return Boolean(
    second &&
      first.instructions === second.instructions &&
      first.display === second.display &&
      JSON.stringify(first.connectionIds) === JSON.stringify(second.connectionIds),
  )
}
