import { getDefaultCustomWidgetLayout } from '../custom-widget-layouts'
import { useState } from 'react'
import { STATIC_COMPOSIO_CATEGORY_CATALOG } from '../../composio-static-catalog'
import { TalkCustomFeedWidget } from '../custom-feed-widget'
import { CLOUD_SPEND, WEBSITE_ACTIVITY, getDemoAnswer } from './fixtures'

const noAction = () => undefined

export function DemoMetricWidget({ name, result, iconUrl, loading = false }: {
  name: string
  result: CustomWidgetResult
  iconUrl: string
  loading?: boolean
}) {
  const [minimized, setMinimized] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const config: CustomFeedWidgetConfig = {
    id: `launch-demo-${name}`, templateId: null, name,
    instructions: '', connectionIds: ['launch-demo-source'],
    display: result.display, layout: getDefaultCustomWidgetLayout(result.display),
  }
  return <TalkCustomFeedWidget config={config} result={result}
    primaryConnection={{ id: 'launch-demo-source', name: 'Sample data', iconUrl, color: '#b5d9f4', tools: [] }}
    minimized={minimized} expanded={expanded} preview={false} loading={loading}
    error="" disabled={false} listToggleDisabled={false} dragging={false}
    onRefresh={noAction} onEdit={noAction} onToggleExpanded={() => setExpanded((value) => !value)}
    onToggleMinimized={() => setMinimized((value) => !value)}
    onRemove={noAction} onOpenUrl={noAction} onActivate={noAction}
    onAsk={async (selections, question) => getDemoAnswer(result, selections, question)}
    onContinueAsTask={async () => ''} onPointerDown={noAction} />
}

export function WebsiteActivityWidget() {
  return <DemoMetricWidget name="Website activity" result={WEBSITE_ACTIVITY}
    iconUrl={STATIC_COMPOSIO_CATEGORY_CATALOG.integrations.posthog.logoUrl} />
}

export function CloudSpendWidget() {
  return <DemoMetricWidget name="Cloud spend" result={CLOUD_SPEND} iconUrl={`${import.meta.env.BASE_URL}icons/web-search.png`} />
}
