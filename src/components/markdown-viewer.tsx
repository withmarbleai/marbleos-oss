import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import {
  getMarkdownAnchorHref,
  getReactNodeText,
  inferWorkspaceHrefFromText,
  isExternalHref,
  isLikelyMarpDeck,
  resolveWorkspaceHref,
  stripFrontmatter,
} from './markdown-preview-utils'
import { MarpViewer } from './marp-viewer'

type MarkdownViewerProps = {
  content: string
  filePath: string
  workspaceRoot?: string | null
  truncated: boolean
  onOpenPath: (path: string) => void
  onRequestEscape?: () => void
}

export function MarkdownViewer({
  content,
  filePath,
  workspaceRoot,
  truncated,
  onOpenPath,
  onRequestEscape,
}: MarkdownViewerProps) {
  const shouldRenderMarpDeck = isLikelyMarpDeck(content)
  const documentContent = stripFrontmatter(content)
  const fileName = filePath.split('/').pop() ?? filePath

  if (shouldRenderMarpDeck) {
    return (
      <div className="flex h-full min-h-0 flex-col bg-[#0b1118]">
        {truncated ? (
          <div className="border-b border-white/8 bg-[rgba(8,12,16,0.86)] px-5 py-2.5 text-[11px] font-medium tracking-[0.02em] text-[#a8b4c4] sm:px-8">
            Preview truncated for large file size.
          </div>
        ) : null}
        <div className="flex min-h-0 flex-1">
          <MarpViewer
            content={content}
            filePath={filePath}
            fileName={fileName}
            onOpenPath={onOpenPath}
            onRequestEscape={onRequestEscape}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-full bg-white">
      {truncated ? (
        <div className="border-b border-[#e5e7eb] bg-[#f8fafc] px-5 py-2.5 text-[11px] font-medium tracking-[0.02em] text-[#5f6f82] sm:px-8">
          Preview truncated for large file size.
        </div>
      ) : null}
      <article className="file-markdown px-5 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-10">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            a: ({ href, node, children, ...props }) => {
              const explicitHref = getMarkdownAnchorHref(href, node)
              const normalizedHref =
                explicitHref || inferWorkspaceHrefFromText(getReactNodeText(children))
              const workspaceTarget =
                normalizedHref.length > 0
                  ? resolveWorkspaceHref(filePath, normalizedHref, workspaceRoot)
                  : null

              if (workspaceTarget !== null) {
                return (
                  <button
                    type="button"
                    className="workspace-link-button"
                    onClick={() => onOpenPath(workspaceTarget)}
                  >
                    {children}
                  </button>
                )
              }

              return (
                <a
                  {...props}
                  href={normalizedHref || undefined}
                  onClick={(event) => {
                    if (!normalizedHref) {
                      event.preventDefault()
                      return
                    }

                    if (isExternalHref(normalizedHref)) {
                      event.preventDefault()
                      void window.marble.openExternalUrl(normalizedHref)
                    }
                  }}
                >
                  {children}
                </a>
              )
            },
            img: ({ src, alt, ...props }) => {
              const normalizedSrc = typeof src === 'string' ? src.trim() : ''
              const canRenderImage =
                /^(https?:|data:)/i.test(normalizedSrc) || normalizedSrc.startsWith('blob:')

              if (canRenderImage) {
                return <img {...props} src={normalizedSrc} alt={alt ?? ''} loading="lazy" />
              }

              return (
                <span className="markdown-image-placeholder">
                  {alt?.trim() || 'Image preview unavailable'}
                  {normalizedSrc ? ` (${normalizedSrc})` : ''}
                </span>
              )
            },
          }}
        >
          {documentContent}
        </ReactMarkdown>
      </article>
    </div>
  )
}
