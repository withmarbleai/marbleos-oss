import { LoaderCircle } from 'lucide-react'
import { useEffect, useRef } from 'react'
import {
  TalkComposerTextInput,
  TalkConversationTurn,
  type TalkComposerTextControl,
  type TalkConversationTurnState,
} from '../conversation-ui'
import type { ToolGroup } from '../../apps-panel-model'
import { TALK_CARD_FOREGROUND_STYLE } from '../theme'
import { CUSTOM_WIDGET_RECOMMENDATION_OPENING_MESSAGE } from './custom-widget-recommendation-prompts'
import { getTalkCustomWidgetTemplate } from './custom-feed-widget-templates'
import { getDefaultCustomWidgetLayout } from './custom-widget-layouts'
import { getRecommendationConnections, resolveWidgetConnections, getWidgetConnectionIconUrl } from './custom-widget-connection-model'
import { WidgetConnectionControls } from './custom-widget-connections'
import type { ComposioConnectionActions } from '../use-composio-connection-actions'
import { CustomWidgetSamplePreview } from './custom-widget-sample-preview'

function getRecommendationPreviewLayout(
  recommendation: CustomWidgetRecommendation,
) {
  if (!recommendation.templateId) {
    return getDefaultCustomWidgetLayout(recommendation.display)
  }

  const template = getTalkCustomWidgetTemplate(recommendation.templateId)
  if (!template) {
    throw new Error('The recommended widget template is no longer available.')
  }
  return template.layout
}

export function CustomWidgetRecommendationSidebar({
  turns,
  busy,
  availableConnections,
  onSubmit,
  onStop,
  stopBusy,
  appearanceMode,
  workspaceFiles,
}: {
  turns: TalkConversationTurnState[]
  busy: boolean
  availableConnections: ToolGroup[]
  onSubmit: (message: string) => void
  onStop: () => void
  stopBusy: boolean
  appearanceMode: AppearanceMode
  workspaceFiles: WorkspaceEntry[]
}) {
  const composerControlRef = useRef<TalkComposerTextControl | null>(null)
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null)
  const conversationEndRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    conversationEndRef.current?.scrollIntoView({ block: 'nearest' })
  }, [turns])

  function submitMessage(value: string) {
    const message = value.trim()
    if (!message || busy || stopBusy) return
    composerControlRef.current?.clear()
    onSubmit(message)
  }

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      style={TALK_CARD_FOREGROUND_STYLE}
    >
      <header className="shrink-0 border-b border-[color:var(--talk-foreground-inner-border)] px-2 pb-4 pt-5">
        <div className="flex items-center justify-between gap-3">
          <h2
            id="talk-custom-widget-library-title"
            className="text-[14px] font-semibold leading-6 text-[color:var(--talk-widget-heading-text)]"
          >
            What deserves your attention?
          </h2>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-5 [scrollbar-color:var(--talk-widget-control-text)_transparent] [scrollbar-width:thin]">
        <p className="whitespace-pre-wrap text-[14px] leading-6 text-[color:var(--talk-foreground-text)]">
          {CUSTOM_WIDGET_RECOMMENDATION_OPENING_MESSAGE}
        </p>
        {turns.length > 0 ? (
          <div className="mt-6 space-y-6 [&_.agent-markdown]:text-[14px] [&_.agent-markdown]:leading-6">
            {turns.map((turn) => (
              <TalkConversationTurn
                key={turn.id}
                {...turn}
                showResponseActions={false}
                highlightResultOutput={false}
                appearanceMode={appearanceMode}
                workspaceFiles={workspaceFiles}
                toolGroups={availableConnections}
              />
            ))}
          </div>
        ) : null}
        <div ref={conversationEndRef} />
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault()
          submitMessage(composerControlRef.current?.getValue() ?? '')
        }}
        className="shrink-0 border-t border-[color:var(--talk-foreground-inner-border)] pt-4"
      >
        <div className="rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] focus-within:border-[color:var(--talk-accent-border)] focus-within:ring-2 focus-within:ring-[color:var(--talk-accent-shadow)]">
          <TalkComposerTextInput
            ref={composerControlRef}
            inputId="talk-widget-recommendation-input"
            textareaRef={composerTextareaRef}
            placeholder="What do you keep checking?"
            placeholderClassName="placeholder:text-[color:var(--talk-foreground-text-subtle)]"
            submitAriaLabel="Send recommendation message"
            leadingControl={null}
            composerBusy={busy || stopBusy}
            imageAttachmentBusy={false}
            holdingDiscussionActive={false}
            taskStopVisible={busy}
            taskStopBusy={stopBusy}
            modeSwitchEnabled={false}
            instructionInvocationEnabled={false}
            selectedInstructions={[]}
            onPaste={() => undefined}
            onStopHoldingDiscussion={() => undefined}
            onStopTask={onStop}
            onSwitchMode={() => undefined}
            onToggleInstruction={() => undefined}
            onRemoveLastInstruction={() => undefined}
            onSubmit={submitMessage}
            onTextChange={() => undefined}
            onMultipleVisualRowsChange={() => undefined}
          />
        </div>
      </form>
    </div>
  )
}

export function CustomWidgetRecommendationGrid({
  recommendations,
  availableConnections,
  busy,
  onSelect,
  connectionActions,
  onBrowseConnections,
}: {
  recommendations: CustomWidgetRecommendation[]
  availableConnections: ToolGroup[]
  busy: boolean
  onSelect: (
    recommendation: CustomWidgetRecommendation,
    connectionIds: string[],
  ) => void
  connectionActions: ComposioConnectionActions
  onBrowseConnections: () => void
}) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-5 [scrollbar-color:var(--talk-widget-control-text)_transparent] [scrollbar-width:thin]">
      <div className="flex min-h-10 items-start pr-7">
        <h2 className="text-[14px] font-semibold text-[color:var(--talk-widget-heading-text)]">
          Recommended widgets
        </h2>
      </div>

      {recommendations.length > 0 ? (
        <div className="mt-5 grid grid-cols-2 gap-4">
          {recommendations.map((recommendation) => {
            const template = recommendation.templateId ? getTalkCustomWidgetTemplate(recommendation.templateId) : null
            const requirements = template ? template.connections : getRecommendationConnections(recommendation.sources, availableConnections, recommendation.integrations)
            const resolved = resolveWidgetConnections(requirements, availableConnections)
            const previewLayout = getRecommendationPreviewLayout(recommendation)
            return (
              <article
                key={recommendation.id}
                className="flex min-h-[318px] flex-col rounded-[20px] border border-[color:var(--talk-foreground-inner-border)] p-4 shadow-[0_10px_26px_var(--talk-foreground-shadow)] transition hover:border-[color:var(--talk-accent-border)]"
                style={{
                  backgroundColor:
                    'color-mix(in oklab, var(--talk-widget-background) 18%, var(--talk-input-background))',
                }}
                data-testid="talk-custom-widget-recommendation"
                data-template-id={recommendation.templateId ?? undefined}
              >
                <CustomWidgetSamplePreview
                  name={recommendation.name}
                  result={recommendation.sampleResult}
                  layout={previewLayout}
                  sourceIconUrl={
                    resolved.length === 1 ? getWidgetConnectionIconUrl(resolved[0].iconUrl) : null
                  }
                />
                <div className="mt-4 flex min-w-0 items-start gap-3">
                  <div className="flex shrink-0 flex-wrap gap-1">
                    {resolved.map((requirement) => requirement.iconUrl ? (
                      <img key={requirement.id} src={getWidgetConnectionIconUrl(requirement.iconUrl)} alt={requirement.name} className="size-8 rounded-lg object-contain" draggable={false} />
                    ) : null)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[13px] font-semibold text-[color:var(--talk-widget-heading-text)]">
                      {recommendation.name}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-[10px] leading-4 text-[color:var(--talk-widget-secondary-text)]">
                      {recommendation.description}
                    </p>
                  </div>
                </div>
                <WidgetConnectionControls
                  requirements={requirements}
                  availableConnections={availableConnections}
                  actions={connectionActions}
                  onBrowseConnections={onBrowseConnections}
                  onSelect={(connectionIds) => onSelect(recommendation, connectionIds)}
                  selectLabel={recommendation.templateId ? 'Use template' : 'Customize'}
                />
              </article>
            )
          })}
        </div>
      ) : busy ? (
        <div className="grid min-h-[420px] place-items-center px-8 text-center">
          <LoaderCircle className="size-5 animate-spin text-[color:var(--talk-accent-button)]" />
        </div>
      ) : null}
    </div>
  )
}
