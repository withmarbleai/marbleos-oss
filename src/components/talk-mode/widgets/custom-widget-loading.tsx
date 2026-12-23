import { getCustomWidgetMetricGroups, isMetricWidgetDisplay, isMetricWidgetResult } from '../../../../shared/custom-widget-metrics.js'
import type { CSSProperties } from 'react'
import './custom-metric-history.css'

export type CustomWidgetLoadingField = {
  label: string
  chart: 'line' | 'bar' | null
}

const LOADING_FIELD_CLASS_NAME = "custom-widget-loading-field relative isolate min-w-0 rounded-xl px-3 py-2 before:absolute before:inset-0 before:-z-10 before:rounded-[inherit] before:bg-[color:var(--talk-foreground-inner-background)] before:content-['']"

export function CustomWidgetLoading({ display, result, fields, expanded }: {
  display: CustomWidgetDisplay
  result: CustomWidgetResult | null
  fields?: CustomWidgetLoadingField[]
  expanded: boolean
}) {
  const plannedGroups = fields?.length
    ? [{ columns: Math.min(fields.length, 2), fields }]
    : isMetricWidgetResult(result)
      ? getCustomWidgetMetricGroups(result).map(group => ({ columns: group.columns, fields: group.metrics.map(metric => ({ label: metric.label, chart: 'history' in metric ? metric.presentation.chart : null })) }))
      : result?.display === 'numbers'
        ? result.groups.map(group => ({ columns: Math.min(group.values.length, 2), fields: group.values.map(value => ({ label: value.label, chart: null })) }))
        : []
  const groups = plannedGroups.some(group => group.fields.length > 0)
    ? plannedGroups
    : [{ columns: 2, fields: [{ label: '', chart: null }, { label: '', chart: null }] }]
  const recordTitles = result?.display === 'feed' ? result.items.map(item => item.title)
    : result?.display === 'calendar' ? result.events.map(event => event.title) : []

  return <div role="status" aria-label="Refreshing widget" aria-busy="true" data-widget-loading>
    <span className="sr-only">Refreshing widget</span>
    {isMetricWidgetDisplay(display) || display === 'numbers' ? (
      (expanded ? groups : groups.slice(0, 1)).map((group, groupIndex) => (
        <section key={groupIndex} className={isMetricWidgetDisplay(display) ? 'custom-metrics-history-group' : 'px-3.5 py-3'}>
          {display === 'numbers' && groups.length === 1 && group.fields.length === 1 ? (
            <div data-loading-field className={`${LOADING_FIELD_CLASS_NAME} flex min-h-[132px] flex-col items-center justify-center`}>
              <p className="mt-2 text-[11px] font-medium text-[color:var(--talk-widget-secondary-text)]">{group.fields[0].label}</p>
            </div>
          ) : (
          <div className={isMetricWidgetDisplay(display) ? 'custom-metrics-history-grid' : 'grid grid-cols-2 gap-x-3 gap-y-2.5'}
            style={{ '--metric-columns': group.columns || 1 } as CSSProperties}>
            {group.fields.map((field, index) => (
              <div key={index} data-loading-field className={`${LOADING_FIELD_CLASS_NAME} ${field.chart ? 'min-h-[280px]' : isMetricWidgetDisplay(display) ? 'min-h-[88px]' : 'min-h-[58px]'}`}>
                {field.label && <p className={isMetricWidgetDisplay(display) ? 'custom-metric-label' : 'truncate text-[10px] font-medium text-[color:var(--talk-widget-secondary-text)]'}>{field.label}</p>}
              </div>
            ))}
          </div>
          )}
        </section>
      ))
    ) : (
      <div className="space-y-5 px-4 py-4">
        {Array.from({ length: expanded ? Math.min(recordTitles.length || 3, 3) : 1 }, (_, index) => <div key={index} data-loading-field className={`${LOADING_FIELD_CLASS_NAME} min-h-[76px]`}>
          {recordTitles[index] && <p className="text-[14px] font-semibold text-[color:var(--talk-widget-heading-text)]">{recordTitles[index]}</p>}
        </div>)}
      </div>
    )}
  </div>
}
