import { Marp } from '@marp-team/marp-core'
import { useEffect, useMemo, useRef } from 'react'

import {
  getWorkspaceAssetBaseHref,
  isExternalHref,
  WORKSPACE_ASSET_PROTOCOL,
  workspaceAssetUrlToPath,
} from './markdown-preview-utils'

type MarpViewerProps = {
  content: string
  filePath: string
  fileName: string
  onOpenPath: (path: string) => void
  onRequestEscape?: () => void
}

type MarpViewerMessage =
  | { type: 'marble:open-workspace-path'; href: string }
  | { type: 'marble:open-external-url'; href: string }
  | { type: 'marble:escape-fullscreen' }

const marp = new Marp()

function escapeHtmlAttribute(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function buildBridgeScript() {
  const workspaceSchemePrefix = JSON.stringify(`${WORKSPACE_ASSET_PROTOCOL}://`)

  return `
;(() => {
  const workspacePrefix = ${workspaceSchemePrefix}
  const externalPattern = /^(https?:|mailto:|tel:)/i
  const blockedPattern = /^(javascript:|data:)/i

  document.addEventListener(
    'click',
    (event) => {
      const target = event.target
      if (!(target instanceof Element)) {
        return
      }

      const anchor = target.closest('a[href]')
      if (!(anchor instanceof HTMLAnchorElement)) {
        return
      }

      const rawHref = anchor.getAttribute('href')?.trim() ?? ''
      if (!rawHref || rawHref.startsWith('#')) {
        return
      }

      if (rawHref.startsWith('//')) {
        event.preventDefault()
        window.parent.postMessage(
          { type: 'marble:open-external-url', href: \`https:\${rawHref}\` },
          '*',
        )
        return
      }

      const resolvedHref = anchor.href
      if (!resolvedHref) {
        return
      }

      if (blockedPattern.test(resolvedHref)) {
        event.preventDefault()
        return
      }

      if (resolvedHref.startsWith(workspacePrefix)) {
        event.preventDefault()
        window.parent.postMessage(
          { type: 'marble:open-workspace-path', href: resolvedHref },
          '*',
        )
        return
      }

      if (externalPattern.test(resolvedHref)) {
        event.preventDefault()
        window.parent.postMessage(
          { type: 'marble:open-external-url', href: resolvedHref },
          '*',
        )
      }
    },
    true,
  )

  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape') {
        return
      }

      window.parent.postMessage({ type: 'marble:escape-fullscreen' }, '*')
    },
    true,
  )
})()
`.trim()
}

function buildViewerDocument(input: {
  html: string
  css: string
  fileName: string
  baseHref: string
}) {
  const bridgeScript = buildBridgeScript()

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta
    name="viewport"
    content="width=device-width, initial-scale=1, viewport-fit=cover"
  />
  <title>${escapeHtmlAttribute(input.fileName)}</title>
  <base href="${escapeHtmlAttribute(input.baseHref)}" />
  <style>${input.css}</style>
  <style>
    :root {
      color-scheme: dark;
    }

    html,
    body {
      margin: 0;
      min-height: 100%;
      background:
        radial-gradient(circle at top, rgba(67, 104, 135, 0.35), transparent 36%),
        linear-gradient(180deg, #0b1118 0%, #0e151d 100%);
    }

    body {
      padding: 20px;
      box-sizing: border-box;
      font-family: Inter, ui-sans-serif, system-ui, sans-serif;
    }

    div.marpit {
      display: grid;
      gap: 20px;
      justify-items: center;
      margin: 0 auto;
    }

    div.marpit > svg {
      display: block;
      width: min(100%, 1280px);
      max-width: 100%;
      height: auto;
      overflow: visible;
      border-radius: 16px;
      box-shadow:
        0 20px 44px rgba(3, 8, 13, 0.42),
        0 2px 0 rgba(255, 255, 255, 0.08);
    }

    div.marpit > svg > foreignObject {
      overflow: visible;
    }
  </style>
</head>
<body>
  ${input.html}
  <script>${bridgeScript}</script>
</body>
</html>`
}

function isMarpViewerMessage(data: unknown): data is MarpViewerMessage {
  if (typeof data !== 'object' || data === null) {
    return false
  }

  const record = data as Record<string, unknown>

  if (
    record.type === 'marble:open-workspace-path' ||
    record.type === 'marble:open-external-url'
  ) {
    return typeof record.href === 'string'
  }

  if (record.type === 'marble:escape-fullscreen') {
    return true
  }

  return false
}

export function MarpViewer({
  content,
  filePath,
  fileName,
  onOpenPath,
  onRequestEscape,
}: MarpViewerProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const renderedDeck = useMemo(() => {
    try {
      return {
        error: null,
        deck: marp.render(content),
      }
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : 'Unable to render Marp preview.',
        deck: null,
      }
    }
  }, [content])
  const srcDoc = useMemo(() => {
    if (!renderedDeck.deck) {
      return null
    }

    return buildViewerDocument({
      html: renderedDeck.deck.html,
      css: renderedDeck.deck.css,
      fileName,
      baseHref: getWorkspaceAssetBaseHref(filePath),
    })
  }, [fileName, filePath, renderedDeck.deck])

  useEffect(() => {
    function handleMessage(event: MessageEvent<unknown>) {
      if (event.source !== iframeRef.current?.contentWindow || !isMarpViewerMessage(event.data)) {
        return
      }

      if (event.data.type === 'marble:open-workspace-path') {
        const targetPath = workspaceAssetUrlToPath(event.data.href)
        if (targetPath) {
          onOpenPath(targetPath)
        }
        return
      }

      if (event.data.type === 'marble:escape-fullscreen') {
        onRequestEscape?.()
        return
      }

      if (isExternalHref(event.data.href)) {
        void window.marble.openExternalUrl(event.data.href)
      }
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [onOpenPath, onRequestEscape])

  if (!srcDoc) {
    return (
      <div className="flex h-full min-h-[220px] items-center justify-center px-4 py-6 text-center text-xs text-[#9ba9b8]">
        {renderedDeck.error ?? 'Unable to render Marp preview.'}
      </div>
    )
  }

  return (
    <div className="marp-viewer flex h-full min-h-0 w-full flex-1 flex-col bg-[#0b1118]">
      <iframe
        ref={iframeRef}
        title={fileName}
        sandbox="allow-scripts"
        srcDoc={srcDoc}
        className="marp-viewer-frame block h-full min-h-0 w-full flex-1 border-0"
      />
    </div>
  )
}
