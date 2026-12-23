import type { CSSProperties } from 'react'

export const CUSTOM_FEED_WIDGET_SURFACE_STYLE = {
  '--talk-widget-background': '#465b68',
  '--talk-widget-header-background': '#506875',
  '--talk-widget-header-border': 'rgba(255,255,255,0.10)',
  '--talk-widget-header-text': '#c2cbd2',
  '--talk-widget-header-control-text': '#8f9ba5',
  '--talk-widget-menu-text': '#9faab2',
  '--talk-widget-chevron-text': '#aeb8bf',
  '--talk-widget-border': '#485d6c',
  '--talk-widget-row-divider': 'rgba(255,255,255,0.07)',
  '--talk-widget-heading-text': '#f0f4f8',
  '--talk-widget-body-text': '#d9dfe4',
  '--talk-widget-secondary-text': '#a6b0b8',
  '--talk-widget-control-text': '#a6b0b8',
  '--talk-widget-chart-line': '#acdbc8',
  '--talk-widget-chart-bar': '#b5d9f4',
  '--talk-widget-chart-decline': '#e5baa8',
} as CSSProperties & Record<`--talk-${string}`, string>
