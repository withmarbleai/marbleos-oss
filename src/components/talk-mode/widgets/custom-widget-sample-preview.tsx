import {
  CustomWidgetConnectorIcon,
  CUSTOM_WIDGET_FRAME_CLASS_NAME,
  CUSTOM_WIDGET_HEADER_CLASS_NAME,
  CUSTOM_WIDGET_HEADER_TITLE_CLASS_NAME,
  CustomWidgetResultContent,
} from './custom-feed-widget'
import { getDefaultCustomWidgetLayout } from './custom-widget-layouts'
import { CUSTOM_FEED_WIDGET_SURFACE_STYLE } from './custom-feed-widget-style'
import './custom-widget-sample-preview.css'

export function CustomWidgetSamplePreview({
  name,
  result,
  layout = getDefaultCustomWidgetLayout(result.display),
  sourceIconUrl,
  showValues = true,
}: {
  name: string
  result: CustomWidgetResult
  layout?: CustomWidgetLayout
  sourceIconUrl: string | null
  showValues?: boolean
}) {
  const primaryConnection = sourceIconUrl ? { iconUrl: sourceIconUrl } : null

  return (
    <div
      aria-label={`${name} preview`}
      style={CUSTOM_FEED_WIDGET_SURFACE_STYLE}
      className={`custom-widget-sample-preview overflow-hidden ${CUSTOM_WIDGET_FRAME_CLASS_NAME}`}
      data-testid="custom-widget-sample-preview"
    >
      <div
        className={`${CUSTOM_WIDGET_HEADER_CLASS_NAME} rounded-t-[17px] border-b border-[color:var(--talk-widget-header-border)]`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <CustomWidgetConnectorIcon connection={primaryConnection} />
          <p className={CUSTOM_WIDGET_HEADER_TITLE_CLASS_NAME}>
            {name}
          </p>
        </div>
      </div>
      <CustomWidgetResultContent
        result={result}
        layout={layout}
        expanded={false}
        interaction={null}
        showValues={showValues}
      />
    </div>
  )
}
