import { LoaderCircle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'

import 'react-pdf/dist/Page/AnnotationLayer.css'
import 'react-pdf/dist/Page/TextLayer.css'

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString()

type PdfViewerProps = {
  content: string
  encoding?: 'utf-8' | 'base64'
  fileName: string
}

function decodeBase64(base64: string) {
  const binary = window.atob(base64)
  const bytes = new Uint8Array(binary.length)

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }

  return bytes
}

export function PdfViewer({ content, encoding, fileName }: PdfViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [containerWidth, setContainerWidth] = useState(0)
  const [pageCount, setPageCount] = useState<number | null>(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    const element = containerRef.current
    if (!element) {
      return
    }

    const updateWidth = () => {
      setContainerWidth(Math.max(0, Math.floor(element.clientWidth)))
    }

    updateWidth()

    const observer = new ResizeObserver(() => {
      updateWidth()
    })
    observer.observe(element)

    return () => observer.disconnect()
  }, [])

  const fileData = useMemo(() => {
    if (encoding !== 'base64') {
      return null
    }

    try {
      return { data: decodeBase64(content) }
    } catch {
      return null
    }
  }, [content, encoding])

  const targetWidth = useMemo(() => {
    if (containerWidth <= 0) {
      return undefined
    }

    const baseWidth = Math.min(containerWidth - 32, 980)
    return Math.max(240, Math.floor(baseWidth))
  }, [containerWidth])

  if (encoding !== 'base64' || !fileData) {
    return (
      <div className="flex h-full min-h-[220px] items-center justify-center px-4 py-6 text-center text-xs text-[#788390]">
        PDF preview is unavailable for this file.
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#dfe4ea]">
      <div
        ref={containerRef}
        className="pdf-scroll-area min-h-0 flex-1 overflow-auto px-4 py-5"
      >
        <Document
          file={fileData}
          loading={
            <div className="flex min-h-[220px] items-center justify-center text-[#56687a]">
              <LoaderCircle className="size-5 animate-spin" />
            </div>
          }
          error={
            <div className="flex min-h-[220px] items-center justify-center px-4 text-center text-sm text-red-700">
              {loadError || 'Unable to render this PDF.'}
            </div>
          }
          onLoadSuccess={({ numPages }) => {
            setPageCount(numPages)
            setLoadError('')
          }}
          onLoadError={(error) => {
            setLoadError(error instanceof Error ? error.message : 'Unable to render this PDF.')
          }}
          className="flex flex-col items-center gap-5"
        >
          {pageCount
            ? Array.from({ length: pageCount }, (_, index) => (
                <Page
                  key={`${fileName}:${index + 1}:${targetWidth ?? 0}`}
                  pageNumber={index + 1}
                  width={targetWidth}
                  renderTextLayer
                  renderAnnotationLayer
                  className="pdf-page"
                  loading={
                    <div className="flex min-h-[220px] items-center justify-center text-[#56687a]">
                      <LoaderCircle className="size-5 animate-spin" />
                    </div>
                  }
                />
              ))
            : null}
        </Document>
      </div>
    </div>
  )
}
