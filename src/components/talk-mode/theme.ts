import type { CSSProperties } from 'react'
import {
  DEFAULT_TALK_BACKGROUND,
  DEFAULT_TALK_PROTOTYPE_PALETTE,
} from './palette-model'

type TalkThemeOption = {
  id: TalkTheme
  label: string
  description: string
  swatch: string
}

type TalkThemeTokens = {
  background: string
  accent: string
  accentText: string
  accentMuted: string
  accentBorder: string
  accentRing: string
  accentSoft: string
  accentStrong: string
  accentButton: string
  accentButtonHover: string
  accentShadow: string
  accentGlow: string
  accentDot: string
  captionBackground: string
  captionBorder: string
  captionText: string
}

const TALK_FOREGROUND_TOKENS = {
  background: 'rgba(255,255,255,0.90)',
  backgroundHover: 'rgba(255,255,255,0.96)',
  border: 'rgba(255,255,255,0.62)',
  text: '#263746',
  textMuted: '#566979',
  textSubtle: '#5f7080',
  innerBackground: 'rgba(46,58,68,0.055)',
  innerBackgroundHover: 'rgba(46,58,68,0.10)',
  innerBorder: 'rgba(46,58,68,0.12)',
  shadow: 'rgba(15,35,50,0.18)',
} as const

export type TalkThemeStyle = CSSProperties & Record<`--talk-${string}`, string>

export const TALK_CARD_FOREGROUND_STYLE = {
  '--talk-foreground-text': 'var(--talk-card-text)',
  '--talk-foreground-text-muted': 'var(--talk-card-text-muted)',
  '--talk-foreground-text-subtle': 'var(--talk-card-text-subtle)',
  '--talk-foreground-border': 'var(--talk-card-border)',
  '--talk-foreground-inner-background': 'var(--talk-card-inner-background)',
  '--talk-foreground-inner-background-hover':
    'var(--talk-card-inner-background-hover)',
  '--talk-foreground-inner-border': 'var(--talk-card-inner-border)',
  '--talk-foreground-shadow': 'var(--talk-card-shadow)',
} as TalkThemeStyle

export const TALK_THEME_OPTIONS: TalkThemeOption[] = [
  {
    id: 'original',
    label: 'Original',
    description: 'Classic Marble graphite with quiet blue accents.',
    swatch: '#7aacca',
  },
  {
    id: 'aqua',
    label: 'Aqua',
    description: 'A brighter aquatic blue for selection states.',
    swatch: '#65d8e8',
  },
  {
    id: 'pink',
    label: 'Bloom',
    description: 'A warm rose accent with a little more color.',
    swatch: '#f29ab7',
  },
]

const TALK_THEME_TOKENS: Record<TalkTheme, TalkThemeTokens> = {
  original: {
    background: DEFAULT_TALK_BACKGROUND,
    accent: '#7aacca',
    accentText: '#d7edf8',
    accentMuted: '#8fc3df',
    accentBorder: 'rgba(122,172,202,0.45)',
    accentRing: 'rgba(122,172,202,0.55)',
    accentSoft: 'rgba(122,172,202,0.10)',
    accentStrong: 'rgba(122,172,202,0.16)',
    accentButton: '#2f4554',
    accentButtonHover: '#3a5568',
    accentShadow: 'rgba(122,172,202,0.18)',
    accentGlow: 'rgba(122,172,202,0.24)',
    accentDot: 'rgba(122,221,235,0.70)',
    captionBackground: 'rgba(15,27,35,0.68)',
    captionBorder: 'rgba(101,216,232,0.20)',
    captionText: '#e4edf2',
  },
  aqua: {
    background:
      'radial-gradient(circle at 8% 8%, rgba(58,203,218,0.14), transparent 30%), radial-gradient(circle at 88% 20%, rgba(73,137,219,0.12), transparent 34%), linear-gradient(180deg, rgba(43,53,61,0.97), rgba(34,42,49,0.99))',
    accent: '#65d8e8',
    accentText: '#d8fbff',
    accentMuted: '#92e7f3',
    accentBorder: 'rgba(101,216,232,0.48)',
    accentRing: 'rgba(101,216,232,0.58)',
    accentSoft: 'rgba(101,216,232,0.12)',
    accentStrong: 'rgba(101,216,232,0.18)',
    accentButton: '#24566a',
    accentButtonHover: '#2c6d82',
    accentShadow: 'rgba(101,216,232,0.20)',
    accentGlow: 'rgba(101,216,232,0.28)',
    accentDot: 'rgba(121,233,245,0.76)',
    captionBackground: 'rgba(12,31,39,0.72)',
    captionBorder: 'rgba(101,216,232,0.26)',
    captionText: '#e8fbff',
  },
  pink: {
    background:
      'radial-gradient(circle at 8% 8%, rgba(242,154,183,0.13), transparent 30%), radial-gradient(circle at 88% 18%, rgba(238,197,118,0.08), transparent 30%), linear-gradient(180deg, rgba(58,53,59,0.97), rgba(45,42,48,0.99))',
    accent: '#f29ab7',
    accentText: '#ffe2ec',
    accentMuted: '#f7b4ca',
    accentBorder: 'rgba(242,154,183,0.48)',
    accentRing: 'rgba(242,154,183,0.58)',
    accentSoft: 'rgba(242,154,183,0.12)',
    accentStrong: 'rgba(242,154,183,0.18)',
    accentButton: '#694055',
    accentButtonHover: '#7d4c64',
    accentShadow: 'rgba(242,154,183,0.20)',
    accentGlow: 'rgba(242,154,183,0.28)',
    accentDot: 'rgba(246,177,205,0.78)',
    captionBackground: 'rgba(39,24,34,0.72)',
    captionBorder: 'rgba(242,154,183,0.28)',
    captionText: '#fff0f5',
  },
}

export function getTalkThemeStyle(theme: TalkTheme): TalkThemeStyle {
  const tokens = TALK_THEME_TOKENS[theme] ?? TALK_THEME_TOKENS.original

  return {
    background: tokens.background,
    '--talk-accent': tokens.accent,
    '--talk-accent-text': tokens.accentText,
    '--talk-accent-muted': tokens.accentMuted,
    '--talk-accent-border': tokens.accentBorder,
    '--talk-accent-ring': tokens.accentRing,
    '--talk-accent-soft': tokens.accentSoft,
    '--talk-accent-strong': tokens.accentStrong,
    '--talk-accent-button': tokens.accentButton,
    '--talk-accent-button-hover': tokens.accentButtonHover,
    '--talk-accent-shadow': tokens.accentShadow,
    '--talk-accent-glow': tokens.accentGlow,
    '--talk-accent-dot': tokens.accentDot,
    '--talk-caption-background': tokens.captionBackground,
    '--talk-caption-border': tokens.captionBorder,
    '--talk-caption-text': tokens.captionText,
    '--talk-foreground-background': TALK_FOREGROUND_TOKENS.background,
    '--talk-foreground-background-hover': TALK_FOREGROUND_TOKENS.backgroundHover,
    '--talk-side-card-background': DEFAULT_TALK_PROTOTYPE_PALETTE.sideCards,
    '--talk-active-card-background': DEFAULT_TALK_PROTOTYPE_PALETTE.activeCards,
    '--talk-widget-background': DEFAULT_TALK_PROTOTYPE_PALETTE.widgets,
    '--talk-input-background': DEFAULT_TALK_PROTOTYPE_PALETTE.inputBar,
    '--talk-task-composer-background':
      DEFAULT_TALK_PROTOTYPE_PALETTE.taskComposer,
    '--talk-task-composer-text-muted':
      DEFAULT_TALK_PROTOTYPE_PALETTE.taskComposerTextMuted,
    '--talk-composer-send-disabled-background':
      DEFAULT_TALK_PROTOTYPE_PALETTE.composerSendDisabledBackground,
    '--talk-composer-send-disabled-text':
      DEFAULT_TALK_PROTOTYPE_PALETTE.composerSendDisabledText,
    '--talk-composer-send-background':
      DEFAULT_TALK_PROTOTYPE_PALETTE.composerSendBackground,
    '--talk-composer-send-text':
      DEFAULT_TALK_PROTOTYPE_PALETTE.composerSendText,
    '--talk-task-panel-background':
      DEFAULT_TALK_PROTOTYPE_PALETTE.taskPanels,
    '--talk-widget-text': DEFAULT_TALK_PROTOTYPE_PALETTE.widgetText,
    '--talk-widget-border': DEFAULT_TALK_PROTOTYPE_PALETTE.widgetBorder,
    '--talk-widget-header-control-hover':
      DEFAULT_TALK_PROTOTYPE_PALETTE.widgetHeaderControlHover,
    '--talk-tool-inventory-border':
      DEFAULT_TALK_PROTOTYPE_PALETTE.toolInventoryBorder,
    '--talk-widget-heading-text': 'var(--talk-widget-text)',
    '--talk-widget-body-text': 'var(--talk-widget-text)',
    '--talk-widget-control-text': 'var(--talk-widget-text)',
    '--talk-widget-secondary-text': 'var(--talk-widget-text)',
    '--talk-widget-file-icon': 'var(--talk-widget-text)',
    '--talk-tool-button-background':
      DEFAULT_TALK_PROTOTYPE_PALETTE.toolIconWells,
    '--talk-tool-button-background-hover':
      DEFAULT_TALK_PROTOTYPE_PALETTE.toolIconWellsHover,
    '--talk-tool-action-badge-background':
      DEFAULT_TALK_PROTOTYPE_PALETTE.toolActionBadgeBackground,
    '--talk-tool-action-badge-text':
      DEFAULT_TALK_PROTOTYPE_PALETTE.toolActionBadgeText,
    '--talk-rail-icon-text': 'rgba(255,255,255,0.58)',
    '--talk-rail-icon-text-hover': 'rgba(255,255,255,0.88)',
    '--talk-input-icon-text': '#536b7e',
    '--talk-input-icon-border': 'rgba(83,107,126,0.30)',
    '--talk-input-icon-background': 'rgba(255,255,255,0.16)',
    '--talk-input-icon-hover-background': 'rgba(83,107,126,0.10)',
    '--talk-side-card-border': 'transparent',
    '--talk-active-card-border': TALK_FOREGROUND_TOKENS.border,
    '--talk-input-border': 'transparent',
    '--talk-mode-discuss-text':
      DEFAULT_TALK_PROTOTYPE_PALETTE.modeDiscussText,
    '--talk-mode-go-text': DEFAULT_TALK_PROTOTYPE_PALETTE.modeGoText,
    '--talk-foreground-border': TALK_FOREGROUND_TOKENS.border,
    '--talk-foreground-text': TALK_FOREGROUND_TOKENS.text,
    '--talk-foreground-text-muted': TALK_FOREGROUND_TOKENS.textMuted,
    '--talk-foreground-text-subtle': TALK_FOREGROUND_TOKENS.textSubtle,
    '--talk-foreground-inner-background': TALK_FOREGROUND_TOKENS.innerBackground,
    '--talk-foreground-inner-background-hover':
      TALK_FOREGROUND_TOKENS.innerBackgroundHover,
    '--talk-foreground-inner-border': TALK_FOREGROUND_TOKENS.innerBorder,
    '--talk-foreground-shadow': TALK_FOREGROUND_TOKENS.shadow,
    '--talk-card-text': TALK_FOREGROUND_TOKENS.text,
    '--talk-card-text-muted': TALK_FOREGROUND_TOKENS.textMuted,
    '--talk-card-text-subtle': TALK_FOREGROUND_TOKENS.textSubtle,
    '--talk-card-link-text': DEFAULT_TALK_PROTOTYPE_PALETTE.cardLinkText,
    '--talk-card-border': TALK_FOREGROUND_TOKENS.border,
    '--talk-card-inner-background': TALK_FOREGROUND_TOKENS.innerBackground,
    '--talk-card-inner-background-hover':
      TALK_FOREGROUND_TOKENS.innerBackgroundHover,
    '--talk-card-inner-border': TALK_FOREGROUND_TOKENS.innerBorder,
    '--talk-card-shadow': TALK_FOREGROUND_TOKENS.shadow,
    '--talk-mcp-call-background':
      DEFAULT_TALK_PROTOTYPE_PALETTE.mcpCallBackground,
    '--talk-mcp-call-secondary-background':
      DEFAULT_TALK_PROTOTYPE_PALETTE.mcpCallSecondaryBackground,
    '--talk-mcp-call-border': DEFAULT_TALK_PROTOTYPE_PALETTE.mcpCallBorder,
    '--talk-mcp-call-text': DEFAULT_TALK_PROTOTYPE_PALETTE.mcpCallText,
    '--talk-mcp-call-muted-text':
      DEFAULT_TALK_PROTOTYPE_PALETTE.mcpCallMutedText,
    '--talk-mcp-call-label-text':
      DEFAULT_TALK_PROTOTYPE_PALETTE.mcpCallLabelText,
    '--talk-integration-card-background':
      DEFAULT_TALK_PROTOTYPE_PALETTE.integrationCardBackground,
    '--talk-integration-card-background-hover':
      DEFAULT_TALK_PROTOTYPE_PALETTE.integrationCardBackgroundHover,
    '--talk-integration-card-border':
      DEFAULT_TALK_PROTOTYPE_PALETTE.integrationCardBorder,
  }
}
