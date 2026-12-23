export type TalkPrototypePalette = {
  sideCards: string
  activeCards: string
  widgets: string
  inputBar: string
  taskComposer: string
  taskComposerTextMuted: string
  composerSendDisabledBackground: string
  composerSendDisabledText: string
  composerSendBackground: string
  composerSendText: string
  taskPanels: string
  toolIconWells: string
  toolIconWellsHover: string
  toolActionBadgeBackground: string
  toolActionBadgeText: string
  widgetText: string
  widgetBorder: string
  widgetHeaderControlHover: string
  toolInventoryBorder: string
  sideCardBorder: string
  activeCardBorder: string
  inputBarBorder: string
  modeDiscussText: string
  modeGoText: string
  cardText: string
  cardTextMuted: string
  cardTextSubtle: string
  cardDangerText: string
  cardDangerTextHover: string
  cardDangerBackground: string
  cardLinkText: string
  cardBorder: string
  cardInnerBg: string
  cardInnerBgHover: string
  cardInnerBorder: string
  cardShadow: string
  mcpCallBackground: string
  mcpCallSecondaryBackground: string
  mcpCallBorder: string
  mcpCallText: string
  mcpCallMutedText: string
  mcpCallLabelText: string
  integrationCardBackground: string
  integrationCardBackgroundHover: string
  integrationCardBorder: string
}

export type TalkBackgroundOption = {
  id: string
  label: string
  value: string
  kind: 'solid' | 'gradient'
}

export const TALK_BACKGROUND_OPTIONS: ReadonlyArray<TalkBackgroundOption> = [
  {
    id: 'current',
    label: 'Current',
    value: '#35434f',
    kind: 'solid',
  },
  {
    id: 'slightly-lighter',
    label: 'Slightly lighter',
    value: '#3a4a57',
    kind: 'solid',
  },
  {
    id: 'deeper',
    label: 'Deeper',
    value: '#2e3a44',
    kind: 'solid',
  },
  {
    id: 'original-gradient',
    label: 'Original gradient',
    value:
      'linear-gradient(180deg, #2e3a44 0%, #35434f 35%, #3c4d5c 70%, #44586a 100%)',
    kind: 'gradient',
  },
  {
    id: 'soft-teal-gradient',
    label: 'Soft teal',
    value: 'linear-gradient(160deg, #31414a 0%, #3f5961 100%)',
    kind: 'gradient',
  },
]

export const DEFAULT_TALK_BACKGROUND = TALK_BACKGROUND_OPTIONS[0].value

const TALK_LIGHT_CARD_TOKENS = {
  cardText: '#263746',
  cardTextMuted: '#566979',
  cardTextSubtle: '#5f7080',
  cardDangerText: '#9F3535',
  cardDangerTextHover: '#7E2929',
  cardDangerBackground: 'rgba(185,48,48,0.10)',
  cardLinkText: '#1F5372',
  cardBorder: 'rgba(255,255,255,0.62)',
  cardInnerBg: 'rgba(46,58,68,0.055)',
  cardInnerBgHover: 'rgba(46,58,68,0.10)',
  cardInnerBorder: 'rgba(46,58,68,0.12)',
  cardShadow: 'rgba(15,35,50,0.18)',
  mcpCallBackground: 'rgba(46,58,68,0.055)',
  mcpCallSecondaryBackground: 'rgba(46,58,68,0.10)',
  mcpCallBorder: 'rgba(46,58,68,0.12)',
  mcpCallText: '#334B5E',
  mcpCallMutedText: '#506575',
  mcpCallLabelText: '#4A6172',
  integrationCardBackground: 'rgba(46,58,68,0.055)',
  integrationCardBackgroundHover: 'rgba(46,58,68,0.10)',
  integrationCardBorder: 'rgba(46,58,68,0.12)',
} as const

const TALK_LIGHT_BORDER_TOKENS = {
  sideCardBorder: 'transparent',
  activeCardBorder: 'rgba(255,255,255,0.62)',
  inputBarBorder: 'transparent',
} as const

const TALK_LIGHT_V1_PALETTE: TalkPrototypePalette = {
  sideCards: '#D3DAE3',
  activeCards: '#F4F6F8',
  widgets: '#C6D6E7',
  inputBar: '#E9EFF5',
  taskComposer: '#FFFFFF',
  taskComposerTextMuted: '#737373',
  composerSendDisabledBackground: '#E5E5E5',
  composerSendDisabledText: '#A3A3A3',
  composerSendBackground: '#263746',
  composerSendText: '#FFFFFF',
  taskPanels: '#FCFCFC',
  toolIconWells: '#E0EEFA',
  toolIconWellsHover: '#EDF7FF',
  toolActionBadgeBackground: '#A4BED7',
  toolActionBadgeText: '#40566A',
  widgetText: '#40566a',
  widgetBorder: 'rgba(255,255,255,0.62)',
  widgetHeaderControlHover: 'rgba(46,58,68,0.10)',
  toolInventoryBorder: 'rgba(255,255,255,0.62)',
  modeDiscussText: '#855B16',
  modeGoText: '#1F5372',
  ...TALK_LIGHT_BORDER_TOKENS,
  ...TALK_LIGHT_CARD_TOKENS,
}

const TALK_DARK_V2_PALETTE: TalkPrototypePalette = {
  sideCards: '#191F24',
  activeCards: '#191F24',
  widgets: '#436170',
  inputBar: '#1C1F22',
  taskComposer: '#29343D',
  taskComposerTextMuted: '#A3A3A3',
  composerSendDisabledBackground: '#A3A3A3',
  composerSendDisabledText: '#29343D',
  composerSendBackground: '#FFFFFF',
  composerSendText: '#29343D',
  taskPanels: 'rgba(17,21,27,0.86)',
  toolIconWells: '#334955',
  toolIconWellsHover: '#263B46',
  toolActionBadgeBackground: '#8A9398',
  toolActionBadgeText: '#1E2529',
  widgetText: '#FFFFFF',
  widgetBorder: '#597F9B',
  widgetHeaderControlHover: '#3A5567',
  toolInventoryBorder: '#385364',
  sideCardBorder: 'transparent',
  activeCardBorder: 'rgba(255,255,255,0.15)',
  inputBarBorder: '#2a3e51',
  modeDiscussText: '#D6A85F',
  modeGoText: '#7AACCA',
  cardText: '#F0F4F8',
  cardTextMuted: '#9BAAB8',
  cardTextSubtle: '#7A8A98',
  cardDangerText: '#F0A0A0',
  cardDangerTextHover: '#FFD2D2',
  cardDangerBackground: 'rgba(248,113,113,0.10)',
  cardLinkText: '#7AACCA',
  cardBorder: 'rgba(255,255,255,0.15)',
  cardInnerBg: 'rgba(255,255,255,0.06)',
  cardInnerBgHover: 'rgba(255,255,255,0.10)',
  cardInnerBorder: 'rgba(255,255,255,0.12)',
  cardShadow: 'rgba(0,0,0,0.35)',
  mcpCallBackground: 'rgba(18,22,28,0.6)',
  mcpCallSecondaryBackground: 'rgba(18,22,28,0.4)',
  mcpCallBorder: 'rgba(255,255,255,0.08)',
  mcpCallText: '#A8B8C8',
  mcpCallMutedText: '#8A95A2',
  mcpCallLabelText: '#6B7D8A',
  integrationCardBackground: '#334955',
  integrationCardBackgroundHover: '#263B46',
  integrationCardBorder: '#3D5765',
}

export const TALK_PALETTE_PRESETS: ReadonlyArray<{
  id: 'light-v1' | 'dark-v2'
  label: string
  colors: TalkPrototypePalette
}> = [
  {
    id: 'light-v1',
    label: 'Light v1',
    colors: TALK_LIGHT_V1_PALETTE,
  },
  {
    id: 'dark-v2',
    label: 'Dark v2',
    colors: TALK_DARK_V2_PALETTE,
  },
]

export const DEFAULT_TALK_PROTOTYPE_PALETTE: TalkPrototypePalette = {
  ...TALK_LIGHT_V1_PALETTE,
}

export function getTalkPrototypePalette(
  mode: AppearanceMode,
): TalkPrototypePalette {
  return {
    ...(mode === 'dark' ? TALK_DARK_V2_PALETTE : TALK_LIGHT_V1_PALETTE),
  }
}

export const TALK_PROTOTYPE_PALETTE_CSS_VARIABLES: Record<
  keyof TalkPrototypePalette,
  `--talk-${string}`
> = {
  sideCards: '--talk-side-card-background',
  activeCards: '--talk-active-card-background',
  widgets: '--talk-widget-background',
  inputBar: '--talk-input-background',
  taskComposer: '--talk-task-composer-background',
  taskComposerTextMuted: '--talk-task-composer-text-muted',
  composerSendDisabledBackground: '--talk-composer-send-disabled-background',
  composerSendDisabledText: '--talk-composer-send-disabled-text',
  composerSendBackground: '--talk-composer-send-background',
  composerSendText: '--talk-composer-send-text',
  taskPanels: '--talk-task-panel-background',
  toolIconWells: '--talk-tool-button-background',
  toolIconWellsHover: '--talk-tool-button-background-hover',
  toolActionBadgeBackground: '--talk-tool-action-badge-background',
  toolActionBadgeText: '--talk-tool-action-badge-text',
  widgetText: '--talk-widget-text',
  widgetBorder: '--talk-widget-border',
  widgetHeaderControlHover: '--talk-widget-header-control-hover',
  toolInventoryBorder: '--talk-tool-inventory-border',
  sideCardBorder: '--talk-side-card-border',
  activeCardBorder: '--talk-active-card-border',
  inputBarBorder: '--talk-input-border',
  modeDiscussText: '--talk-mode-discuss-text',
  modeGoText: '--talk-mode-go-text',
  cardText: '--talk-card-text',
  cardTextMuted: '--talk-card-text-muted',
  cardTextSubtle: '--talk-card-text-subtle',
  cardDangerText: '--talk-card-danger-text',
  cardDangerTextHover: '--talk-card-danger-text-hover',
  cardDangerBackground: '--talk-card-danger-background',
  cardLinkText: '--talk-card-link-text',
  cardBorder: '--talk-card-border',
  cardInnerBg: '--talk-card-inner-background',
  cardInnerBgHover: '--talk-card-inner-background-hover',
  cardInnerBorder: '--talk-card-inner-border',
  cardShadow: '--talk-card-shadow',
  mcpCallBackground: '--talk-mcp-call-background',
  mcpCallSecondaryBackground: '--talk-mcp-call-secondary-background',
  mcpCallBorder: '--talk-mcp-call-border',
  mcpCallText: '--talk-mcp-call-text',
  mcpCallMutedText: '--talk-mcp-call-muted-text',
  mcpCallLabelText: '--talk-mcp-call-label-text',
  integrationCardBackground: '--talk-integration-card-background',
  integrationCardBackgroundHover: '--talk-integration-card-background-hover',
  integrationCardBorder: '--talk-integration-card-border',
}
