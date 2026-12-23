import { X } from 'lucide-react'
import { useMemo } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { resolveChangelogAssetUrl } from '../lib/app-updates'
import { ModalLayer } from './modal-layer'

type WhatsNewModalProps = {
  version: string
  markdown: string
  dismissing?: boolean
  onDismiss: () => void
}

function splitChangelogMarkdown(markdown: string) {
  const normalized = markdown.replace(/\r\n/g, '\n').trim()
  if (!normalized) {
    return {
      title: null,
      body: '',
    }
  }

  const lines = normalized.split('\n')
  let firstContentLineIndex = 0
  while (firstContentLineIndex < lines.length && !lines[firstContentLineIndex].trim()) {
    firstContentLineIndex += 1
  }

  const headingMatch = lines[firstContentLineIndex]?.match(/^#\s+(.+)$/)
  if (!headingMatch) {
    return {
      title: null,
      body: normalized,
    }
  }

  const remainingLines = lines.filter((_, index) => index !== firstContentLineIndex)
  return {
    title: headingMatch[1].trim(),
    body: remainingLines.join('\n').trim(),
  }
}

function extractHtmlAttribute(tag: string, attributeName: string) {
  const match = tag.match(
    new RegExp(`\\b${attributeName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'),
  )
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? ''
}

function escapeMarkdownAltText(value: string) {
  return value.replace(/[[\]\\]/g, '\\$&')
}

function normalizeChangelogMarkdown(markdown: string, version: string) {
  return markdown.replace(/<img\b[^>]*\/?>/gi, (tag) => {
    const src = extractHtmlAttribute(tag, 'src')
    const resolvedSrc = src ? resolveChangelogAssetUrl(version, src) : null
    if (!resolvedSrc) {
      return ''
    }

    const alt = escapeMarkdownAltText(extractHtmlAttribute(tag, 'alt') || 'image')
    return `![${alt}](<${resolvedSrc}>)`
  })
}

export function WhatsNewModal({
  version,
  markdown,
  dismissing = false,
  onDismiss,
}: WhatsNewModalProps) {
  const normalizedMarkdown = useMemo(
    () => normalizeChangelogMarkdown(markdown, version),
    [markdown, version],
  )
  const content = useMemo(() => splitChangelogMarkdown(normalizedMarkdown), [normalizedMarkdown])
  const title = content.title || `What's new in v${version}`

  return (
    <ModalLayer
      onDismiss={onDismiss}
      dismissDisabled={dismissing}
      positionClassName="fixed"
      zIndexClassName="z-[80]"
      labelledBy="whats-new-modal-title"
      panelClassName="flex max-h-[min(760px,calc(100vh-64px))] w-full max-w-[860px] flex-col overflow-hidden rounded-[28px] border border-white/10 bg-[linear-gradient(180deg,rgba(33,38,44,0.98)_0%,rgba(23,28,34,0.98)_100%)] shadow-2xl"
    >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-white/8 px-6 py-5">
          <div>
            <p className="text-[11px] uppercase tracking-[0.24em] text-[#6f8190]">Updated</p>
            <h2
              id="whats-new-modal-title"
              className="mt-2 text-[24px] font-semibold tracking-[-0.02em] text-[#eef3f7]"
            >
              {title}
            </h2>
            <p className="mt-2 text-sm text-[#8f9daa]">Now running MarbleOS v{version}</p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            disabled={dismissing}
            aria-label="Close What's New"
            className="rounded-full border border-white/10 p-2 text-[#9fb0bd] transition hover:bg-white/8 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 sm:px-7 sm:py-6">
          <article className="whats-new-markdown">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                a: ({ href, ...props }) => (
                  <a
                    {...props}
                    href={
                      typeof href === 'string'
                        ? resolveChangelogAssetUrl(version, href) ?? href
                        : href
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                ),
                img: ({ src, alt, ...props }) => {
                  const normalizedSrc = typeof src === 'string' ? src.trim() : ''
                  const resolvedSrc =
                    resolveChangelogAssetUrl(version, normalizedSrc) ?? normalizedSrc
                  const canRenderImage = /^(https?:|data:)/i.test(resolvedSrc)

                  if (canRenderImage) {
                    return (
                      <img
                        {...props}
                        src={resolvedSrc}
                        alt={alt ?? ''}
                        className="my-3 rounded-xl border border-white/10"
                        loading="lazy"
                      />
                    )
                  }

                  return (
                    <span className="text-xs text-[#8f9daa]">
                      [image: {alt?.trim() || 'Image preview unavailable'}]
                    </span>
                  )
                },
              }}
            >
              {content.body || normalizedMarkdown}
            </ReactMarkdown>
          </article>
        </div>

        <div className="flex shrink-0 justify-end border-t border-white/8 px-6 py-4">
          <button
            type="button"
            onClick={onDismiss}
            disabled={dismissing}
            className="rounded-full bg-[#3b6b8a] px-4 py-2 text-sm font-medium text-[#eef3f7] transition hover:bg-[#4a7d9e] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {dismissing ? 'Closing...' : 'Continue'}
          </button>
        </div>
    </ModalLayer>
  )
}
