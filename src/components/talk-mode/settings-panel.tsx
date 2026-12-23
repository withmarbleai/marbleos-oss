import {
  ArrowLeft,
  Check,
  ChevronDown,
  Download,
  FolderOpen,
  KeyRound,
  LoaderCircle,
  LogIn,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { AiConnectionFields, type AiConnectionFieldsProps } from '../ai-connection-fields'
import { AppearanceModeToggle } from '../appearance-mode-toggle'
import { ChatGptModelToggle } from '../chatgpt-model-toggle'
import { CodexReasoningEffortSelect } from '../codex-reasoning-effort-select'
import { WorkspacePickerRow } from '../workspace-picker-row'
import { AI_PROVIDER_OPTIONS, type AiProviderId } from '../../lib/ai-connection-draft'
import { ChatGptAccounts, type ChatGptAccountsProps } from '../chatgpt-accounts'
import { ProviderKeySettings, type ProviderKeySettingsProps } from '../provider-key-settings'
import { TALK_THEME_OPTIONS } from './theme'

type TalkSettingsPanelProps = {
  aiConnection: AiConnectionSummary | null
  workspaceRoot: string | null
  workspaceTitle: string
  setupBusyAction: 'connect' | 'create-workspace' | 'reset-history' | null
  setupError: string
  appVersion: string | null
  talkTheme: TalkTheme
  appearanceMode: AppearanceMode
  talkShowIntroMessage: boolean
  talkShowSuggestionPills: boolean
  talkShowHoldingWidget: boolean
  reasoningEffort: CodexReasoningEffort
  chatGptModel: ChatGptModel | null
  chatGptModels: BootstrapPayload['chatGptModels']
  onRefreshChatGptModels: () => Promise<void>
  appUpdateReadyInSettings: boolean
  appUpdateVersion: string | null
  appUpdateDescription: string
  appUpdateInstallBusy: boolean
  talkShowMarbleOutputFiles: boolean
  thinking: boolean
  onSetSelectedAiProvider: (providerId: AiProviderId) => void
  onResetAiConnectionDraft: () => void
  onInstallAppUpdate: () => void
  onCreateWorkspace: () => void
  onOpenWorkspace: () => Promise<void> | void
  onSelectWorkspace: (workspaceRoot: string) => Promise<void>
  onRenameWorkspace: (
    item: WorkspaceListItem,
    displayName: string,
  ) => Promise<WorkspaceListItem>
  onSetTalkTheme: (theme: TalkTheme) => void
  onSetAppearanceMode: (mode: AppearanceMode) => void
  onSetTalkShowIntroMessage: (show: boolean) => void
  onSetTalkShowSuggestionPills: (show: boolean) => void
  onSetTalkShowHoldingWidget: (show: boolean) => void
  onSetTalkShowMarbleOutputFiles: (show: boolean) => void
  onSetReasoningEffort: (effort: CodexReasoningEffort) => Promise<void>
  onSetChatGptModel: (model: ChatGptModel) => Promise<void>
  onCloseSettings: () => void
  onBackToMarble: () => void
  onResetThreadHistory: () => void
} & AiConnectionFieldsProps & ProviderKeySettingsProps & Omit<ChatGptAccountsProps, 'busy'>


const TALK_THEME_PICKER_ENABLED = false

function getProviderLabel(providerId: AiConnectionSummary['providerId'] | undefined) {
  return AI_PROVIDER_OPTIONS.find((option) => option.id === providerId)?.label ?? 'Not connected'
}

function TalkSettingsToggleRow({
  label,
  description,
  checked,
  onToggle,
  className = '',
}: {
  label: string
  description: string
  checked: boolean
  onToggle: () => void
  className?: string
}) {
  return (
    <div className={`flex items-center justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <p className="text-sm font-medium text-[#e4e8ed]">
          {label}
        </p>
        <p className="mt-0.5 text-xs leading-5 text-[#8796a3]">
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={checked}
        onClick={onToggle}
        className={`relative h-7 w-12 shrink-0 rounded-full border transition ${
          checked
            ? 'border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-button)]'
            : 'border-white/10 bg-white/8'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute top-1/2 size-5 -translate-y-1/2 rounded-full bg-[#edf3f7] shadow-[0_6px_16px_rgba(0,0,0,0.28)] transition ${
            checked ? 'left-6' : 'left-1'
          }`}
        />
      </button>
    </div>
  )
}

export function TalkSettingsPanel({
  aiConnection,
  providerKeys,
  onSetProviderKey,
  codexAuthStatus,
  onSignOutChatGpt,
  workspaceRoot,
  workspaceTitle,
  selectedAiProvider,
  openAiApiKeyInput,
  claudeApiKeyInput,
  claudeModelInput,
  setupBusyAction,
  setupError,
  appVersion,
  talkTheme,
  appearanceMode,
  talkShowIntroMessage,
  talkShowSuggestionPills,
  talkShowHoldingWidget,
  reasoningEffort,
  chatGptModel,
  chatGptModels,
  onRefreshChatGptModels,
  appUpdateReadyInSettings,
  appUpdateVersion,
  appUpdateDescription,
  appUpdateInstallBusy,
  talkShowMarbleOutputFiles,
  thinking,
  onSetSelectedAiProvider,
  onSetOpenAiApiKeyInput,
  onSetClaudeApiKeyInput,
  onSetClaudeModelInput,
  onSaveAiConnection,
  onResetAiConnectionDraft,
  onInstallAppUpdate,
  onCreateWorkspace,
  onOpenWorkspace,
  onSelectWorkspace,
  onRenameWorkspace,
  onSetTalkTheme,
  onSetAppearanceMode,
  onSetTalkShowIntroMessage,
  onSetTalkShowSuggestionPills,
  onSetTalkShowHoldingWidget,
  onSetTalkShowMarbleOutputFiles,
  onSetReasoningEffort,
  onSetChatGptModel,
  onCloseSettings,
  onBackToMarble,
  onResetThreadHistory,
}: TalkSettingsPanelProps) {
  const actionsDisabled = thinking
  const connectionBusy = setupBusyAction === 'connect'
  const currentProviderLabel =
    aiConnection?.label || getProviderLabel(aiConnection?.providerId)
  const selectedProvider = AI_PROVIDER_OPTIONS.find(
    (option) => option.id === selectedAiProvider,
  )
  const [modifyingConnection, setModifyingConnection] = useState(false)
  const editingConnection = modifyingConnection || !aiConnection?.configured
  const [providerPickerOpen, setProviderPickerOpen] = useState(false)
  const [workspacePickerOpen, setWorkspacePickerOpen] = useState(false)
  const [workspaceItems, setWorkspaceItems] = useState<WorkspaceListItem[]>([])
  const [workspaceLoading, setWorkspaceLoading] = useState(false)
  const [workspaceError, setWorkspaceError] = useState('')
  const [workspaceSelectingRoot, setWorkspaceSelectingRoot] = useState<string | null>(null)
  const [workspaceActionRoot, setWorkspaceActionRoot] = useState<string | null>(null)

  function cancelConnectionEdit() {
    onResetAiConnectionDraft()
    setProviderPickerOpen(false)
    setModifyingConnection(false)
  }

  async function saveConnectionEdit(providerId = selectedAiProvider, clientId?: string) {
    const saved = await onSaveAiConnection(providerId, clientId)
    if (saved) {
      setProviderPickerOpen(false)
      setModifyingConnection(false)
    }
    return saved
  }

  async function openWorkspacePicker() {
    if (workspacePickerOpen) {
      setWorkspacePickerOpen(false)
      return
    }

    setProviderPickerOpen(false)
    setWorkspacePickerOpen(true)
    setWorkspaceLoading(true)
    setWorkspaceError('')
    setWorkspaceActionRoot(null)

    try {
      setWorkspaceItems(await window.marble.listWorkspaces())
    } catch (error) {
      setWorkspaceError(
        error instanceof Error ? error.message : 'Unable to load workspaces.',
      )
    } finally {
      setWorkspaceLoading(false)
    }
  }

  async function selectWorkspaceFromPicker(nextWorkspaceRoot: string) {
    setWorkspaceSelectingRoot(nextWorkspaceRoot)
    setWorkspaceError('')

    try {
      await onSelectWorkspace(nextWorkspaceRoot)
      setWorkspacePickerOpen(false)
    } catch (error) {
      setWorkspaceError(
        error instanceof Error ? error.message : 'Unable to open workspace.',
      )
    } finally {
      setWorkspaceSelectingRoot(null)
    }
  }

  async function renameWorkspaceFromPicker(
    item: WorkspaceListItem,
    displayName: string,
  ) {
    const trimmedName = displayName.trim()
    if (!trimmedName) {
      const message = 'Workspace name is required.'
      setWorkspaceError(message)
      throw new Error(message)
    }

    setWorkspaceActionRoot(item.root)
    setWorkspaceError('')

    try {
      const renamedWorkspace = await onRenameWorkspace(item, trimmedName)
      setWorkspaceItems((current) =>
        current.map((workspaceItem) =>
          workspaceItem.root === item.root ? renamedWorkspace : workspaceItem,
        ),
      )
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to rename workspace.'
      setWorkspaceError(message)
      throw error instanceof Error ? error : new Error(message)
    } finally {
      setWorkspaceActionRoot(null)
    }
  }

  return (
    <div className="marble-fade-in flex min-h-0 flex-1 flex-col pb-7 pt-14">
      <div className="flex items-start justify-between gap-3 px-7">
        <div>
          <h2 className="font-serif text-2xl leading-tight tracking-[-0.02em] text-[#f1efe6]">
            Settings
          </h2>
          {appVersion ? (
            <p className="mt-1 text-[10px] font-medium tracking-[0.18em] text-[#53616c]">
              Version {appVersion}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <AppearanceModeToggle
            mode={appearanceMode}
            onChange={onSetAppearanceMode}
            disabled={actionsDisabled}
          />
          <button
            type="button"
            onClick={onCloseSettings}
            className="grid size-8 shrink-0 place-items-center rounded-full text-[#8fa1b0] transition hover:bg-white/8 hover:text-[#eef3f7]"
            aria-label="Close settings"
            title="Close settings"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      <div className="mt-6 min-h-0 flex-1 overflow-y-auto px-7">
        {setupError ? (
          <div role="alert" className="mb-4 rounded-xl bg-red-900/20 px-3 py-2.5 text-sm text-red-300">
            {setupError}
          </div>
        ) : null}
        <section>
          <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.28em] text-[#7f91a1]">
            Workspace
          </p>

          <div className="relative mt-3 rounded-[14px] border border-white/8 bg-[rgba(18,22,28,0.62)] px-4 py-3.5">
            <button
              type="button"
              onClick={() => void openWorkspacePicker()}
              className="flex w-full items-center justify-between gap-3 text-left"
              aria-haspopup="listbox"
              aria-expanded={workspacePickerOpen}
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[#e4e8ed]">
                  {workspaceTitle}
                </p>
              </div>
              <ChevronDown
                className={`size-4 shrink-0 text-[#7e909f] transition ${
                  workspacePickerOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {workspacePickerOpen ? (
              <div
                role="listbox"
                className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 max-h-[300px] overflow-y-auto rounded-xl border border-white/10 bg-[rgba(18,22,28,0.98)] p-1.5 shadow-[0_18px_50px_rgba(0,0,0,0.42)] backdrop-blur-xl"
              >
                <button
                  type="button"
                  onClick={() => {
                    setWorkspacePickerOpen(false)
                    onCreateWorkspace()
                  }}
                  disabled={setupBusyAction !== null || workspaceSelectingRoot !== null || workspaceActionRoot !== null}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[#dce5ed] transition hover:bg-white/8 disabled:opacity-60"
                >
                  <Plus className="size-4 shrink-0 text-[color:var(--talk-accent-muted)]" />
                  <span className="min-w-0 flex-1 truncate text-[12px] font-medium">
                    New workspace
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWorkspacePickerOpen(false)
                    void onOpenWorkspace()
                  }}
                  disabled={
                    actionsDisabled ||
                    workspaceSelectingRoot !== null ||
                    workspaceActionRoot !== null
                  }
                  className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[#dce5ed] transition hover:bg-white/8 disabled:opacity-60"
                >
                  <FolderOpen className="size-4 shrink-0 text-[color:var(--talk-accent-muted)]" />
                  <span className="min-w-0 flex-1 truncate text-[12px] font-medium">
                    Open folder
                  </span>
                </button>

                <div className="my-1.5 h-px bg-white/8" />

                {workspaceLoading ? (
                  <div className="flex items-center gap-2 px-3 py-3 text-[12px] text-[#9faab6]">
                    <LoaderCircle className="size-3.5 animate-spin" />
                    <span>Loading workspaces...</span>
                  </div>
                ) : null}

                {!workspaceLoading && workspaceError ? (
                  <div className="px-3 py-3 text-[12px] leading-5 text-red-300">
                    {workspaceError}
                  </div>
                ) : null}

                {!workspaceLoading && !workspaceError && workspaceItems.length === 0 ? (
                  <div className="px-3 py-3 text-[12px] leading-5 text-[#9faab6]">
                    No Marble workspaces yet.
                  </div>
                ) : null}

                {!workspaceLoading && !workspaceError
                  ? workspaceItems.map((item) => {
                      const current = item.root === workspaceRoot
                      const selecting = workspaceSelectingRoot === item.root
                      const actionBusy = workspaceActionRoot === item.root

                      return (
                        <WorkspacePickerRow
                          key={item.root}
                          item={item}
                          current={current}
                          selecting={selecting}
                          actionBusy={actionBusy}
                          disabled={
                            workspaceSelectingRoot !== null ||
                            workspaceActionRoot !== null
                          }
                          onSelect={() => void selectWorkspaceFromPicker(item.root)}
                          onRename={(displayName) =>
                            renameWorkspaceFromPicker(item, displayName)
                          }
                        />
                      )
                    })
                  : null}
              </div>
            ) : null}
          </div>
        </section>

        {appUpdateReadyInSettings ? (
          <section className="mt-6">
            <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.28em] text-[#7f91a1]">
              Software update
            </p>

            <div className="mt-3 rounded-[14px] border border-[#3F72A8]/35 bg-[#3F72A8]/10 px-4 py-3.5">
              <div className="flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[#3F72A8] text-white">
                  <Download className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-sm font-medium text-[#e4e8ed]">
                    {appUpdateVersion
                      ? `MarbleOS ${appUpdateVersion} is ready`
                      : 'MarbleOS update ready'}
                  </span>
                  <span className="mt-0.5 block break-words text-xs leading-5 text-[#a8c2d3]">
                    {appUpdateDescription}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={appUpdateInstallBusy}
                  onClick={onInstallAppUpdate}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#3F72A8] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#35608C] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {appUpdateInstallBusy ? (
                    <LoaderCircle className="size-3.5 animate-spin" />
                  ) : null}
                  Update now
                </button>
              </div>
            </div>
          </section>
        ) : null}

        <section className="mt-6">
          <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.28em] text-[#7f91a1]">
            AI connection
          </p>

          <div className="mt-3 rounded-[14px] border border-white/8 bg-[rgba(18,22,28,0.62)] px-4 py-3.5">
            {!editingConnection ? (
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wide text-[#748492]">
                      Model connection
                    </p>
                    <p className="mt-1 truncate text-sm font-medium text-[#e4e8ed]">
                      {currentProviderLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={connectionBusy}
                    onClick={() => {
                      setProviderPickerOpen(false)
                      setModifyingConnection(true)
                    }}
                    className="shrink-0 rounded-full border border-white/10 px-3 py-1.5 text-xs font-medium text-[color:var(--talk-accent-text)] transition hover:bg-white/8 disabled:opacity-45"
                  >
                    Modify
                  </button>
                </div>

                {aiConnection?.providerId === 'marble' && aiConnection.configured ? (
                  <div className="mt-3 space-y-3 border-t border-white/8 pt-3">
                    <ChatGptModelToggle
                      value={chatGptModel}
                      models={chatGptModels}
                      onRefresh={onRefreshChatGptModels}
                      disabled={actionsDisabled}
                      onChange={onSetChatGptModel}
                    />
                  </div>
                ) : null}
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-[#748492]">
                  Model connection
                </label>
                <div className="relative">
                  <button
                    type="button"
                    disabled={connectionBusy}
                    onClick={() => {
                      setWorkspacePickerOpen(false)
                      setProviderPickerOpen((current) => !current)
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/20 px-3 py-3 text-left text-sm font-medium text-[#e4e8ed] transition hover:bg-white/[0.055] focus:outline-none focus:ring-1 focus:ring-[color:var(--talk-accent-ring)] disabled:opacity-55"
                    aria-haspopup="listbox"
                    aria-expanded={providerPickerOpen}
                  >
                    <span className="truncate">{selectedProvider?.label}</span>
                    <ChevronDown
                      className={`size-4 shrink-0 text-[#7e909f] transition ${
                        providerPickerOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {providerPickerOpen ? (
                    <div
                      role="listbox"
                      className="absolute left-0 right-0 top-[calc(100%+8px)] z-20 overflow-hidden rounded-xl border border-white/10 bg-[rgba(18,22,28,0.98)] shadow-[0_18px_50px_rgba(0,0,0,0.42)] backdrop-blur-xl"
                    >
                      {AI_PROVIDER_OPTIONS.map((option) => {
                        const selected = selectedAiProvider === option.id

                        return (
                          <button
                            key={option.id}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => {
                              onSetSelectedAiProvider(option.id)
                              setProviderPickerOpen(false)
                            }}
                            className={`flex w-full items-start gap-3 border-b border-white/6 px-3 py-3 text-left transition last:border-b-0 ${
                              selected
                                ? 'bg-[rgba(59,107,138,0.18)]'
                                : 'hover:bg-white/8'
                            }`}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium text-[#e7edf2]">
                                {option.label}
                              </span>
                              <span className="mt-0.5 block text-xs leading-5 text-[#8796a3]">
                                {option.description}
                              </span>
                            </span>
                            {selected ? (
                              <Check className="mt-1 size-4 shrink-0 text-[color:var(--talk-accent-muted)]" />
                            ) : null}
                          </button>
                        )
                      })}
                    </div>
                  ) : null}
                </div>
              </div>
            )}
          </div>

          {editingConnection ? (
            <AiConnectionFields
              selectedAiProvider={selectedAiProvider}
              openAiApiKeyInput={openAiApiKeyInput}
              claudeApiKeyInput={claudeApiKeyInput}
              claudeModelInput={claudeModelInput}
              onSetOpenAiApiKeyInput={onSetOpenAiApiKeyInput}
              onSetClaudeApiKeyInput={onSetClaudeApiKeyInput}
              onSetClaudeModelInput={onSetClaudeModelInput}
              providerKeys={providerKeys}
            />
          ) : null}

          {editingConnection && selectedAiProvider === 'marble' ? (
            <ChatGptAccounts
              codexAuthStatus={codexAuthStatus}
              onSignOutChatGpt={onSignOutChatGpt}
              onSaveAiConnection={saveConnectionEdit}
              busy={setupBusyAction !== null}
            />
          ) : null}

          {editingConnection ? (
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={setupBusyAction !== null}
                onClick={() => void saveConnectionEdit()}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[color:var(--talk-accent-button)] px-5 py-3 text-sm font-medium text-[#eaf0f6] transition hover:bg-[color:var(--talk-accent-button-hover)] disabled:opacity-40"
              >
                {connectionBusy ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : selectedAiProvider === 'marble' ? (
                  <LogIn className="size-4" />
                ) : (
                  <KeyRound className="size-4" />
                )}
                {selectedAiProvider === 'marble' ? 'Continue with ChatGPT' : 'Save connection'}
              </button>
              {aiConnection?.configured ? (
                <button
                  type="button"
                  disabled={setupBusyAction !== null}
                  onClick={cancelConnectionEdit}
                  className="rounded-full border border-white/10 px-4 py-3 text-sm font-medium text-[#b8c5d0] transition hover:bg-white/8 disabled:opacity-40"
                >
                  Cancel
                </button>
              ) : null}
            </div>
          ) : null}
        </section>

        <div className="mt-6">
          <ProviderKeySettings providerKeys={providerKeys} onSetProviderKey={onSetProviderKey} />
        </div>

        <section className="mt-6">
          <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.28em] text-[#7f91a1]">
            Experience
          </p>
          <div className="mt-2 rounded-[14px] border border-white/8 bg-[rgba(18,22,28,0.62)] px-4 py-3.5">
            {/* Theme picker is hidden for later; maybe remove it if the accent
                variants are not useful. */}
            {TALK_THEME_PICKER_ENABLED ? (
              <div className="mb-3 border-b border-white/6 pb-3">
                <div className="mb-2">
                  <p className="text-sm font-medium text-[#e4e8ed]">
                    Theme
                  </p>
                  <p className="mt-0.5 text-xs leading-5 text-[#8796a3]">
                    Choose the accent color
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {TALK_THEME_OPTIONS.map((option) => {
                    const selected = talkTheme === option.id

                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={actionsDisabled}
                        aria-pressed={selected}
                        onClick={() => {
                          onSetTalkTheme(option.id)
                        }}
                        className={`flex min-w-0 flex-col items-start gap-2 rounded-xl border px-3 py-2.5 text-left transition disabled:opacity-45 ${
                          selected
                            ? 'border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-soft)] shadow-[0_0_18px_var(--talk-accent-shadow)]'
                            : 'border-white/8 bg-black/15 hover:border-white/14 hover:bg-white/[0.055]'
                        }`}
                        title={option.description}
                      >
                        <span
                          className="size-4 rounded-full border border-white/20 shadow-[0_0_14px_currentColor]"
                          style={{
                            backgroundColor: option.swatch,
                            color: option.swatch,
                          }}
                          aria-hidden="true"
                        />
                        <span className="truncate text-[12px] font-medium text-[#e4e8ed]">
                          {option.label}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}
            <TalkSettingsToggleRow
              label="Show Holding widget"
              description="Show Holding and the Now or Later composer"
              checked={talkShowHoldingWidget}
              onToggle={() => onSetTalkShowHoldingWidget(!talkShowHoldingWidget)}
              className="border-b border-white/6 pb-3"
            />
            <TalkSettingsToggleRow
              label="Show intro message on startup"
              description="Show Marble's Talk greeting when the app starts"
              checked={talkShowIntroMessage}
              onToggle={() => onSetTalkShowIntroMessage(!talkShowIntroMessage)}
              className="border-b border-white/6 py-3"
            />
            <TalkSettingsToggleRow
              label="Show suggestion pills"
              description="Show suggested task pills under the input bar"
              checked={talkShowSuggestionPills}
              onToggle={() => onSetTalkShowSuggestionPills(!talkShowSuggestionPills)}
              className="border-b border-white/6 py-3"
            />
            <TalkSettingsToggleRow
              label="Show Marble-created files"
              description="Include Marble outputs in the Files widget"
              checked={talkShowMarbleOutputFiles}
              onToggle={() => onSetTalkShowMarbleOutputFiles(!talkShowMarbleOutputFiles)}
              className="pt-3"
            />
            <div className="mt-3 border-t border-white/6 pt-3">
              <CodexReasoningEffortSelect
                value={reasoningEffort}
                disabled={actionsDisabled}
                onOpen={() => {
                  setProviderPickerOpen(false)
                  setWorkspacePickerOpen(false)
                }}
                onChange={onSetReasoningEffort}
              />
            </div>
          </div>
        </section>

        <section className="mt-6">
          <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.28em] text-[#7f91a1]">
            Conversation
          </p>
          <div className="mt-2 overflow-hidden rounded-[14px] border border-white/8 bg-[rgba(18,22,28,0.62)]">
            <button
              type="button"
              disabled={actionsDisabled}
              onClick={onResetThreadHistory}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-white/8 disabled:pointer-events-none disabled:opacity-55"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[#d39b9b]/12 text-[#e5aaa9]">
                <RotateCcw className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-[#f0d4d4]">
                  Reset thread history
                </span>
                <span className="mt-0.5 block text-xs leading-5 text-[#9d8d91]">
                  Clear the current Talk conversation context
                </span>
              </span>
            </button>
          </div>
        </section>
      </div>

      <div className="border-t border-white/6 px-7 pt-4">
        <button
          type="button"
          disabled={actionsDisabled}
          onClick={onBackToMarble}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/10 bg-white/[0.045] px-5 py-3 text-sm font-medium text-[#dce6ee] transition hover:bg-white/8 disabled:opacity-55"
        >
          <ArrowLeft className="size-4" />
          Switch to Classic Marble
        </button>
      </div>
    </div>
  )
}
