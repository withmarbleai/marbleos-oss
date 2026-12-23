import { useEffect, useMemo, useRef } from 'react'

import { getWorkspaceAssetBaseHref } from './markdown-preview-utils'

type HtmlViewerProps = {
  content: string
  filePath: string
  fileName: string
  onRequestEscape?: () => void
}

type HtmlViewerMessage = { type: 'marble:escape-fullscreen' }

function buildBridgeScript() {
  return `
;(() => {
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

function injectBridgeScript(content: string) {
  const bridgeScript = `<script>${buildBridgeScript()}</script>`
  if (/<\/body>/i.test(content)) {
    return content.replace(/<\/body>/i, `${bridgeScript}</body>`)
  }

  return `${content}${bridgeScript}`
}

function escapeHtmlAttribute(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function injectBaseHref(content: string, filePath: string) {
  if (!filePath.trim() || /<base\b[^>]*>/i.test(content)) {
    return content
  }

  const baseTag = `<base href="${escapeHtmlAttribute(getWorkspaceAssetBaseHref(filePath))}">`

  if (/<head\b[^>]*>/i.test(content)) {
    return content.replace(/<head\b[^>]*>/i, (match) => `${match}${baseTag}`)
  }

  if (/<html\b[^>]*>/i.test(content)) {
    return content.replace(
      /<html\b[^>]*>/i,
      (match) => `${match}<head>${baseTag}</head>`,
    )
  }

  return `<!doctype html><html><head>${baseTag}</head><body>${content}</body></html>`
}

function isHtmlViewerMessage(data: unknown): data is HtmlViewerMessage {
  if (typeof data !== 'object' || data === null) {
    return false
  }

  return (data as Record<string, unknown>).type === 'marble:escape-fullscreen'
}

export function HtmlViewer({ content, filePath, fileName, onRequestEscape }: HtmlViewerProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const srcDoc = useMemo(
    () => injectBridgeScript(injectBaseHref(content, filePath)),
    [content, filePath],
  )

  useEffect(() => {
    function handleMessage(event: MessageEvent<unknown>) {
      if (event.source !== iframeRef.current?.contentWindow || !isHtmlViewerMessage(event.data)) {
        return
      }

      onRequestEscape?.()
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [onRequestEscape])

  if (!content.trim()) {
    return (
      <div className="flex h-full min-h-[220px] items-center justify-center px-4 py-6 text-center text-xs text-[#788390]">
        HTML preview is unavailable for this file.
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <iframe
        ref={iframeRef}
        title={fileName}
        sandbox="allow-scripts"
        srcDoc={srcDoc}
        className="h-full min-h-[320px] w-full border-0 bg-white"
      />
    </div>
  )
}
