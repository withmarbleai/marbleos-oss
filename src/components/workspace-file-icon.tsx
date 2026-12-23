import { FileText } from 'lucide-react'
import { useEffect, useState } from 'react'

import { isLikelyMarpDeck } from './markdown-preview-utils'

function appAsset(path: string) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`
}

function isMarkdownFilePath(path: string) {
  return /\.(md|markdown|mkd)$/i.test(path)
}

function isSvgFilePath(path: string) {
  return /\.svg$/i.test(path)
}

function isHtmlFilePath(path: string) {
  return /\.html?$/i.test(path)
}

function isPdfFilePath(path: string) {
  return /\.pdf$/i.test(path)
}

function isSpreadsheetFilePath(path: string) {
  return /\.(csv|tsv|xlsx|xls)$/i.test(path)
}

function isSlidesFilePath(path: string) {
  return /\.(ppt|pptx|key|odp)$/i.test(path)
}

function fileIconUrl(path: string) {
  if (isHtmlFilePath(path)) {
    return appAsset('icons/html-light.svg')
  }

  if (isPdfFilePath(path)) {
    return appAsset('icons/pdf.svg')
  }

  if (isSpreadsheetFilePath(path)) {
    return appAsset('icons/sheets.svg')
  }

  if (isSlidesFilePath(path)) {
    return appAsset('icons/slides.svg')
  }

  return null
}

const svgThumbnailCache = new Map<string, string>()
const markdownVisualCache = new Map<string, 'slides' | 'default'>()

function svgDataUrl(content: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(content)}`
}

function fileVisualCacheKey(path: string, modifiedAt?: string) {
  return `${path}::${modifiedAt ?? ''}`
}

export function WorkspaceFileIcon({
  path,
  modifiedAt,
  className,
  fallbackIconClassName = 'text-[#8dadb8]',
  strokeWidth = 1.25,
}: {
  path: string
  modifiedAt?: string
  className: string
  fallbackIconClassName?: string
  strokeWidth?: number
}) {
  const fallbackIconUrl = fileIconUrl(path)
  const markdownCacheKey = fileVisualCacheKey(path, modifiedAt)
  const [svgThumbnail, setSvgThumbnail] = useState<string | null>(() => {
    if (!isSvgFilePath(path)) {
      return null
    }

    return svgThumbnailCache.get(path) ?? null
  })
  const [markdownVisual, setMarkdownVisual] = useState<'slides' | 'default'>(() => {
    if (!isMarkdownFilePath(path)) {
      return 'default'
    }

    return markdownVisualCache.get(markdownCacheKey) ?? 'default'
  })

  useEffect(() => {
    if (!isSvgFilePath(path)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSvgThumbnail(null)
      return
    }

    const cachedSvg = svgThumbnailCache.get(path)
    if (cachedSvg) {
      setSvgThumbnail(cachedSvg)
      return
    }

    let cancelled = false

    void window.marble
      .readFile(path)
      .then((file) => {
        if (cancelled || file.isBinary || !file.content.trim()) {
          return
        }

        const nextThumbnail = svgDataUrl(file.content)
        svgThumbnailCache.set(path, nextThumbnail)
        setSvgThumbnail(nextThumbnail)
      })
      .catch(() => {
        // Fall back to the default file icon if the SVG thumbnail cannot be loaded.
      })

    return () => {
      cancelled = true
    }
  }, [path])

  useEffect(() => {
    if (!isMarkdownFilePath(path)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMarkdownVisual('default')
      return
    }

    const cachedVisual = markdownVisualCache.get(markdownCacheKey)
    if (cachedVisual) {
      setMarkdownVisual(cachedVisual)
      return
    }

    let cancelled = false

    void window.marble
      .readFile(path)
      .then((file) => {
        if (cancelled || file.isBinary) {
          return
        }

        const nextVisual = isLikelyMarpDeck(file.content) ? 'slides' : 'default'
        markdownVisualCache.set(markdownCacheKey, nextVisual)
        setMarkdownVisual(nextVisual)
      })
      .catch(() => {
        // Fall back to the default file icon if markdown analysis fails.
      })

    return () => {
      cancelled = true
    }
  }, [markdownCacheKey, path])

  if (isSvgFilePath(path) && svgThumbnail) {
    return <img src={svgThumbnail} alt="" className={`${className} object-contain`} draggable={false} />
  }

  if (isMarkdownFilePath(path) && markdownVisual === 'slides') {
    return (
      <img
        src={appAsset('icons/slides.svg')}
        alt=""
        className={`${className} object-contain`}
        draggable={false}
      />
    )
  }

  if (fallbackIconUrl) {
    return <img src={fallbackIconUrl} alt="" className={`${className} object-contain`} draggable={false} />
  }

  return (
    <FileText
      className={`${className} ${fallbackIconClassName}`}
      strokeWidth={strokeWidth}
    />
  )
}
