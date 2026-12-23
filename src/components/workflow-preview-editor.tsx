import { LoaderCircle, Maximize2, PencilLine, Trash2, X } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import googleMapsIcon from '/icons/apps/google-maps.png?url&inline'
import googleSearchIcon from '/icons/apps/google-search.webp?url&inline'
import instagramIcon from '/icons/apps/instagram.svg?url&inline'
import linkedinIcon from '/icons/apps/linkedin.png?url&inline'
import pinterestIcon from '/icons/apps/pinterest.webp?url&inline'
import tiktokIcon from '/icons/apps/tiktok.png?url&inline'
import graphicIcon from '/icons/graphic.svg?url&inline'
import googleSlidesProductIcon from '/icons/google-slides.svg?url&inline'
import htmlIcon from '/icons/html.svg?url&inline'
import pdfIcon from '/icons/pdf.svg?url&inline'
import redditIcon from '/icons/reddit.png?url&inline'
import sheetsIcon from '/icons/sheets.svg?url&inline'
import slidesIcon from '/icons/slides.svg?url&inline'
import svgIcon from '/icons/svg.svg?url&inline'
import webSearchIcon from '/icons/web-search.svg?url&inline'

type WorkflowPreviewQuickAction = {
  label: string
  prompt: string
  type: 'quick' | 'custom'
}

type WorkflowPreviewEditableTarget = {
  tagName: string
  textContent?: string
  outerHTML: string
}

type WorkflowPreviewEditorProps = {
  content: string
  fileName: string
  onRequestEscape?: () => void
  onHtmlChange?: (html: string) => void
  onEditApplied?: (input: {
    instruction: string
    scope: 'element' | 'preview' | 'remove'
    target: WorkflowPreviewEditableTarget
  }) => void
  onRequestQuickActions: (input: {
    target: WorkflowPreviewEditableTarget
  }) => Promise<{ actions: WorkflowPreviewQuickAction[] }>
  onRequestElementEdit: (input: {
    instruction: string
    currentHtml: string
    target: WorkflowPreviewEditableTarget
  }) => Promise<{ scope: 'element' | 'preview' | 'remove'; html: string }>
  onRequestPreviewEdit: (input: {
    instruction: string
    currentHtml: string
  }) => Promise<{ scope: 'preview'; html: string }>
}

const PREVIEW_ICON_DATA_URLS: Record<string, string> = {
  'icons/apps/google-maps.png': googleMapsIcon,
  'icons/apps/google-search.webp': googleSearchIcon,
  'icons/apps/instagram.svg': instagramIcon,
  'icons/apps/linkedin.png': linkedinIcon,
  'icons/apps/pinterest.webp': pinterestIcon,
  'icons/apps/tiktok.png': tiktokIcon,
  'icons/google-slides.svg': googleSlidesProductIcon,
  'icons/graphic.svg': graphicIcon,
  'icons/html.svg': htmlIcon,
  'icons/pdf.svg': pdfIcon,
  'icons/reddit.png': redditIcon,
  'icons/sheets.svg': sheetsIcon,
  'icons/slides.svg': slidesIcon,
  'icons/svg.svg': svgIcon,
  'icons/web-search.svg': webSearchIcon,
}

type WorkflowPreviewSelectMessage = {
  type: 'marble:select-element'
  nodeId: string
  tagName: string
  textContent?: string
  outerHTML: string
  rect: { left: number; top: number; width: number; height: number }
}

type WorkflowPreviewClearSelectionMessage = {
  type: 'marble:clear-selection'
}

type WorkflowPreviewHtmlUpdatedMessage = {
  type: 'marble:html-updated'
  html: string
}

type WorkflowPreviewContextMenuMessage = {
  type: 'marble:context-menu'
  nodeId: string
  tagName: string
  textContent?: string
  outerHTML: string
  rect: { left: number; top: number; width: number; height: number }
  clientX: number
  clientY: number
}

type WorkflowPreviewFocusTransformMessage = {
  type: 'marble:focus-transform'
  transform: string
}

type WorkflowPreviewUndoMessage = {
  type: 'marble:undo'
}

type WorkflowPreviewRedoMessage = {
  type: 'marble:redo'
}

type WorkflowPreviewEscapeMessage = {
  type: 'marble:escape'
}

type WorkflowPreviewMessage =
  | WorkflowPreviewSelectMessage
  | WorkflowPreviewClearSelectionMessage
  | WorkflowPreviewHtmlUpdatedMessage
  | WorkflowPreviewContextMenuMessage
  | WorkflowPreviewFocusTransformMessage
  | WorkflowPreviewUndoMessage
  | WorkflowPreviewRedoMessage
  | WorkflowPreviewEscapeMessage

type ActionMenuAnchor = {
  centerX: number
  top: number
  bottom: number
}

function buildBridgeScript() {
  return `
;(() => {
  const VIEWPORT_ID = 'marble-preview-viewport'
  const SCALE_ID = 'marble-preview-scale'
  const CONTENT_ID = 'marble-preview-content'
  const BRIDGE_STYLE_ID = 'marble-preview-style'
  const IGNORED_TAGS = new Set(['HTML', 'HEAD', 'BODY', 'STYLE', 'SCRIPT', 'META', 'LINK'])
  let lastHover = null
  let selectedEl = null
  let nodeIdCounter = 0
  let resizeViewport = null
  const SOURCE_CARD_SELECTOR = '.slot-source, .bar-source, .reel-source'

  function setupViewportScale() {
    const body = document.body
    if (!body) {
      return
    }

    let viewport = document.getElementById(VIEWPORT_ID)
    let scaleRoot = document.getElementById(SCALE_ID)
    let contentRoot = document.getElementById(CONTENT_ID)

    if (!(viewport instanceof HTMLDivElement) || !(scaleRoot instanceof HTMLDivElement) || !(contentRoot instanceof HTMLDivElement)) {
      viewport = document.createElement('div')
      viewport.id = VIEWPORT_ID

      scaleRoot = document.createElement('div')
      scaleRoot.id = SCALE_ID

      contentRoot = document.createElement('div')
      contentRoot.id = CONTENT_ID

      const nodesToMove = []
      for (const node of Array.from(body.childNodes)) {
        if (
          node instanceof HTMLScriptElement &&
          node.dataset.marblePreviewBridge === 'true'
        ) {
          continue
        }
        nodesToMove.push(node)
      }

      for (const node of nodesToMove) {
        contentRoot.appendChild(node)
      }

      scaleRoot.appendChild(contentRoot)
      viewport.appendChild(scaleRoot)
      body.appendChild(viewport)
    }

    if (!resizeViewport) {
      resizeViewport = () => {
        const viewportEl = document.getElementById(VIEWPORT_ID)
        const scaleRootEl = document.getElementById(SCALE_ID)
        const contentRootEl = document.getElementById(CONTENT_ID)
        if (!(viewportEl instanceof HTMLElement) || !(scaleRootEl instanceof HTMLElement) || !(contentRootEl instanceof HTMLElement)) {
          return
        }

        // Reset scale so we can measure natural content size
        scaleRootEl.style.transform = 'none'
        contentRootEl.style.width = window.innerWidth + 'px'

        const contentHeight = contentRootEl.scrollHeight || 1
        const scaleX = 1
        const scaleY = contentHeight > window.innerHeight ? window.innerHeight / contentHeight : 1
        const scale = Math.min(scaleX, scaleY)
        scaleRootEl.style.transform = 'scale(' + scale + ')'
      }

      window.addEventListener('resize', resizeViewport)
    }

    const runResize = () => {
      if (typeof resizeViewport !== 'function') {
        return
      }

      resizeViewport()
      requestAnimationFrame(() => {
        if (typeof resizeViewport === 'function') {
          resizeViewport()
        }
      })
    }

    runResize()
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      document.fonts.ready.then(() => {
        runResize()
      }).catch(() => {})
    }
  }

  const NON_SELECTABLE_IDS = new Set([VIEWPORT_ID, SCALE_ID, CONTENT_ID])

  function isSelectable(el) {
    if (!(el instanceof Element) || IGNORED_TAGS.has(el.tagName)) return false
    if (NON_SELECTABLE_IDS.has(el.id)) return false
    // Skip the top-level page container (direct child of content root)
    if (el.parentElement && el.parentElement.id === CONTENT_ID) return false
    return true
  }

  function toElement(target) {
    if (target instanceof Element) {
      return target
    }
    return target instanceof Node ? target.parentElement : null
  }

  function toEditableElement(target) {
    const el = toElement(target)
    if (!(el instanceof Element)) {
      return null
    }

    const sourceCard = el.closest(SOURCE_CARD_SELECTOR)
    if (sourceCard instanceof Element) {
      return sourceCard
    }

    return el
  }

  function clearHover() {
    if (!lastHover || lastHover === selectedEl) {
      lastHover = null
      return
    }

    lastHover.style.outline = ''
    lastHover.style.outlineOffset = ''
    lastHover.style.cursor = ''
    lastHover = null
  }

  function clearSelected() {
    if (!selectedEl) {
      return
    }

    selectedEl.style.outline = ''
    selectedEl.style.outlineOffset = ''
    selectedEl.style.cursor = ''
    selectedEl = null
  }

  function applySelected(el) {
    if (!(el instanceof Element)) {
      clearSelected()
      return
    }

    if (selectedEl && selectedEl !== el) {
      clearSelected()
    }

    selectedEl = el
    selectedEl.style.outline = '2px solid #0C8CE9'
    selectedEl.style.outlineOffset = '2px'
    selectedEl.style.cursor = 'pointer'
  }

  function ensureNodeId(el) {
    if (!el.dataset.marbleNodeId) {
      nodeIdCounter += 1
      el.dataset.marbleNodeId = 'marble-node-' + nodeIdCounter
    }
    return el.dataset.marbleNodeId
  }

  function serializeCleanDocument() {
    const clone = document.documentElement.cloneNode(true)
    if (!(clone instanceof HTMLElement)) {
      return document.documentElement.outerHTML
    }

    clone.querySelector('#marble-preview-style')?.remove()
    clone.querySelector('script[data-marble-preview-bridge="true"]')?.remove()

    // Strip interaction styles baked onto elements
    clone.querySelectorAll('[data-marble-node-id]').forEach((el) => {
      if (el instanceof HTMLElement) {
        el.style.outline = ''
        el.style.outlineOffset = ''
        el.style.cursor = ''
        el.removeAttribute('data-marble-node-id')
      }
    })
    clone.querySelectorAll('.marble-source-below').forEach((el) => {
      el.classList.remove('marble-source-below')
    })

    const contentRoot = clone.querySelector('#' + CONTENT_ID)
    const viewport = clone.querySelector('#' + VIEWPORT_ID)
    const body = clone.querySelector('body')

    if (contentRoot && viewport && body) {
      const fragment = document.createDocumentFragment()
      while (contentRoot.firstChild) {
        fragment.appendChild(contentRoot.firstChild)
      }
      viewport.replaceWith(fragment)
    }

    return '<!DOCTYPE html>\\n' + clone.outerHTML
  }

  function syncAttributes(target, source) {
    if (!(target instanceof Element) || !(source instanceof Element)) {
      return
    }

    const sourceAttributeNames = new Set(Array.from(source.attributes).map((attribute) => attribute.name))
    Array.from(target.attributes).forEach((attribute) => {
      if (!sourceAttributeNames.has(attribute.name)) {
        target.removeAttribute(attribute.name)
      }
    })

    Array.from(source.attributes).forEach((attribute) => {
      target.setAttribute(attribute.name, attribute.value)
    })
  }

  function activateScripts(root) {
    if (!(root instanceof Element) && !(root instanceof DocumentFragment)) {
      return
    }

    root.querySelectorAll('script').forEach((script) => {
      if (!(script instanceof HTMLScriptElement) || script.dataset.marblePreviewBridge === 'true') {
        return
      }

      const replacement = document.createElement('script')
      Array.from(script.attributes).forEach((attribute) => {
        replacement.setAttribute(attribute.name, attribute.value)
      })
      replacement.textContent = script.textContent
      script.replaceWith(replacement)
    })
  }

  function normalizeNestedSourceCards(root) {
    if (!(root instanceof Element) && !(root instanceof DocumentFragment)) {
      return
    }

    root.querySelectorAll(SOURCE_CARD_SELECTOR).forEach((card) => {
      if (!(card instanceof HTMLElement)) {
        return
      }

      const nested = Array.from(card.querySelectorAll(SOURCE_CARD_SELECTOR))
        .filter((candidate) => candidate !== card)
        .at(-1)
      if (!(nested instanceof HTMLElement)) {
        return
      }

      card.replaceChildren(...Array.from(nested.childNodes))
    })
  }

  function replacePreviewDocument(html) {
    if (typeof html !== 'string' || !html.trim()) {
      return
    }

    const parser = new DOMParser()
    const nextDoc = parser.parseFromString(html, 'text/html')
    const nextHtml = nextDoc.documentElement
    const nextHead = nextDoc.head
    const nextBody = nextDoc.body
    const contentRoot = document.getElementById(CONTENT_ID)
    if (!(nextHtml instanceof HTMLElement) || !(nextHead instanceof HTMLHeadElement) || !(nextBody instanceof HTMLBodyElement) || !(contentRoot instanceof HTMLDivElement)) {
      return
    }

    clearHover()
    clearSelected()

    syncAttributes(document.documentElement, nextHtml)
    syncAttributes(document.body, nextBody)

    const preservedHeadNodes = Array.from(document.head.childNodes).filter((node) => {
      return (
        (node instanceof HTMLElement && node.id === BRIDGE_STYLE_ID) ||
        (node instanceof HTMLScriptElement && node.dataset.marblePreviewBridge === 'true')
      )
    })

    const headFragment = document.createDocumentFragment()
    Array.from(nextHead.childNodes).forEach((node) => {
      headFragment.appendChild(document.importNode(node, true))
    })
    preservedHeadNodes.forEach((node) => {
      headFragment.appendChild(node)
    })
    document.head.replaceChildren(headFragment)
    activateScripts(document.head)

    const bodyFragment = document.createDocumentFragment()
    Array.from(nextBody.childNodes).forEach((node) => {
      bodyFragment.appendChild(document.importNode(node, true))
    })
    normalizeNestedSourceCards(bodyFragment)
    contentRoot.replaceChildren(bodyFragment)
    activateScripts(contentRoot)

    setupViewportScale()
  }

  function emitHtmlUpdated() {
    window.parent.postMessage(
      {
        type: 'marble:html-updated',
        html: serializeCleanDocument(),
      },
      '*',
    )
  }

  function restoreFocusTransform(transform) {
    if (typeof transform !== 'string' || !transform) return
    const scaleRoot = document.getElementById(SCALE_ID)
    if (!scaleRoot) return
    scaleRoot.style.transform = transform
  }

  function exitFocusInternal() {
    const scaleRoot = document.getElementById(SCALE_ID)
    const contentRoot = document.getElementById(CONTENT_ID)
    if (!scaleRoot || !contentRoot) return

    contentRoot.style.width = window.innerWidth + 'px'
    const contentHeight = contentRoot.scrollHeight || 1
    const scale = contentHeight > window.innerHeight ? window.innerHeight / contentHeight : 1

    scaleRoot.style.transition = 'transform 0.35s cubic-bezier(0.4, 0, 0.2, 1)'
    scaleRoot.style.transform = 'scale(' + scale + ')'
    setTimeout(() => { scaleRoot.style.transition = ''; }, 400)

    clearHover()
    clearSelected()
  }

  function getSourceCardsForElement(el) {
    const cards = new Set()
    if (!(el instanceof Element)) {
      return []
    }

    if (el.matches(SOURCE_CARD_SELECTOR)) {
      cards.add(el)
    }

    const sourceOwner = el.closest('.slot, .bar-slot, .reel-slot')
    if (sourceOwner) {
      sourceOwner.querySelectorAll(SOURCE_CARD_SELECTOR).forEach((card) => cards.add(card))
    }

    el.querySelectorAll(SOURCE_CARD_SELECTOR).forEach((card) => cards.add(card))
    return Array.from(cards).filter((card) => card instanceof HTMLElement)
  }

  function repositionSourceCardsNear(el) {
    const cards = getSourceCardsForElement(el)
    if (cards.length === 0) {
      return
    }

    for (const card of cards) {
      card.classList.remove('marble-source-below')
    }

    requestAnimationFrame(() => {
      for (const card of cards) {
        const rect = card.getBoundingClientRect()
        if (rect.top < 8) {
          card.classList.add('marble-source-below')
        }
      }
    })
  }

  function hasTextSelection() {
    const selection = window.getSelection()
    return Boolean(selection && !selection.isCollapsed && selection.toString().length > 0)
  }

  document.addEventListener(
    'mouseover',
    (event) => {
      const el = toEditableElement(event.target)
      if (!isSelectable(el)) {
        clearHover()
        return
      }

      if (el === selectedEl || el === lastHover) {
        return
      }

      clearHover()
      el.style.outline = '2px solid #0C8CE9'
      el.style.outlineOffset = '2px'
      el.style.cursor = 'pointer'
      repositionSourceCardsNear(el)
      lastHover = el
    },
    true,
  )

  document.addEventListener(
    'mouseout',
    (event) => {
      const el = toEditableElement(event.target)
      if (el && el === lastHover && el !== selectedEl) {
        clearHover()
      }
    },
    true,
  )

  document.addEventListener(
    'click',
    (event) => {
      const el = toEditableElement(event.target)
      if (!isSelectable(el)) {
        clearHover()
        clearSelected()
        window.parent.postMessage({ type: 'marble:clear-selection' }, '*')
        return
      }

      event.preventDefault()
      event.stopPropagation()

      const nodeId = ensureNodeId(el)
      applySelected(el)
      clearHover()

      const rect = el.getBoundingClientRect()
      window.parent.postMessage(
        {
          type: 'marble:select-element',
          nodeId,
          tagName: el.tagName.toLowerCase(),
          textContent: (el.textContent || '').trim().slice(0, 240),
          outerHTML: el.outerHTML,
          rect: {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          },
        },
        '*',
      )
    },
    true,
  )

  document.addEventListener(
    'contextmenu',
    (event) => {
      if (hasTextSelection()) {
        return
      }

      const el = toEditableElement(event.target)
      if (!isSelectable(el)) {
        return
      }

      event.preventDefault()
      event.stopPropagation()

      const nodeId = ensureNodeId(el)
      const rect = el.getBoundingClientRect()
      window.parent.postMessage(
        {
          type: 'marble:context-menu',
          nodeId,
          tagName: el.tagName.toLowerCase(),
          textContent: (el.textContent || '').trim().slice(0, 240),
          outerHTML: el.outerHTML,
          rect: {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          },
          clientX: event.clientX,
          clientY: event.clientY,
        },
        '*',
      )
    },
    true,
  )

  document.addEventListener(
    'copy',
    (event) => {
      const selectionText = window.getSelection()?.toString() ?? ''
      if (!selectionText) {
        return
      }

      event.preventDefault()
      if (!event.clipboardData) {
        throw new Error('The copy event did not provide writable clipboard data.')
      }

      event.clipboardData.setData('text/plain', selectionText)
    },
    true,
  )

  document.addEventListener('keydown', (event) => {
    var isCtrlOrCmd = event.metaKey || event.ctrlKey
    if (isCtrlOrCmd && event.key === 'z' && !event.shiftKey) {
      event.preventDefault()
      window.parent.postMessage({ type: 'marble:undo' }, '*')
    } else if (
      (isCtrlOrCmd && event.key === 'z' && event.shiftKey) ||
      (isCtrlOrCmd && event.key === 'y')
    ) {
      event.preventDefault()
      window.parent.postMessage({ type: 'marble:redo' }, '*')
    } else if (event.key === 'Escape') {
      window.parent.postMessage({ type: 'marble:escape' }, '*')
    }
  })

  window.addEventListener('message', (event) => {
    const data = event.data
    if (!data || typeof data !== 'object') {
      return
    }

    if (data.type === 'marble:clear-selection') {
      clearHover()
      clearSelected()
      return
    }

    if (data.type === 'marble:replace-document-html') {
      const html = typeof data.html === 'string' ? data.html : ''
      replacePreviewDocument(html)
      const transform =
        typeof data.restoreFocusTransform === 'string' ? data.restoreFocusTransform : ''
      if (transform) {
        restoreFocusTransform(transform)
      }
      return
    }

    if (data.type === 'marble:focus-element') {
      const nodeId = typeof data.nodeId === 'string' ? data.nodeId : ''
      if (!nodeId) return
      const target = document.querySelector('[data-marble-node-id="' + nodeId.replaceAll('"', '\\"') + '"]')
      if (!(target instanceof Element)) return
      const scaleRoot = document.getElementById(SCALE_ID)
      const viewport = document.getElementById(VIEWPORT_ID)
      if (!scaleRoot || !viewport) return

      const elRect = target.getBoundingClientRect()
      const vpWidth = viewport.clientWidth
      const vpHeight = viewport.clientHeight

      // Get current scale from the transform
      const currentTransform = scaleRoot.style.transform || ''
      const scaleMatch = currentTransform.match(/scale\\(([^)]+)\\)/)
      const currentScale = scaleMatch ? parseFloat(scaleMatch[1]) : 1

      // Element position in unscaled coordinates
      const naturalLeft = elRect.left / currentScale
      const naturalTop = elRect.top / currentScale
      const naturalWidth = elRect.width / currentScale
      const naturalHeight = elRect.height / currentScale

      // Calculate zoom to fit element with padding
      const padding = 40
      const focusScale = Math.min(
        (vpWidth - padding * 2) / naturalWidth,
        (vpHeight - padding * 2) / naturalHeight,
        3 // max zoom
      )

      // Calculate translate to center the element
      const translateX = (vpWidth / 2) - (naturalLeft + naturalWidth / 2) * focusScale
      const translateY = (vpHeight / 2) - (naturalTop + naturalHeight / 2) * focusScale

      var focusTransform = 'translate(' + translateX + 'px, ' + translateY + 'px) scale(' + focusScale + ')'
      scaleRoot.style.transition = 'transform 0.35s cubic-bezier(0.4, 0, 0.2, 1)'
      scaleRoot.style.transform = focusTransform
      setTimeout(() => { scaleRoot.style.transition = ''; }, 400)

      window.parent.postMessage({ type: 'marble:focus-transform', transform: focusTransform }, '*')

      clearHover()
      clearSelected()
      return
    }

    if (data.type === 'marble:apply-focus-transform') {
      restoreFocusTransform(typeof data.transform === 'string' ? data.transform : '')
      return
    }

    if (data.type === 'marble:exit-focus') {
      exitFocusInternal()
      return
    }

    if (data.type === 'marble:apply-element-html') {
      const nodeId = typeof data.nodeId === 'string' ? data.nodeId : ''
      const html = typeof data.html === 'string' ? data.html : ''
      if (!nodeId) {
        return
      }

      const target = document.querySelector('[data-marble-node-id="' + nodeId.replaceAll('"', '\\"') + '"]')
      if (!(target instanceof Element)) {
        return
      }

      clearHover()
      clearSelected()

      if (!html.trim()) {
        target.remove()
      } else {
        target.outerHTML = html
        normalizeNestedSourceCards(document.body)
      }

      emitHtmlUpdated()
    }
  })

  setupViewportScale()
})()
`.trim()
}

function normalizeInjectedPreviewContent(content: string) {
  if (typeof content !== 'string' || !content.trim()) {
    return content
  }

  try {
    const parser = new DOMParser()
    const doc = parser.parseFromString(content, 'text/html')

    doc.getElementById('marble-preview-style')?.remove()
    doc.querySelector('script[data-marble-preview-bridge="true"]')?.remove()

    normalizePreviewAssetUrls(doc)

    const contentRoot = doc.getElementById('marble-preview-content')
    const viewport = doc.getElementById('marble-preview-viewport')
    if (contentRoot && viewport && doc.body) {
      const fragment = doc.createDocumentFragment()
      while (contentRoot.firstChild) {
        fragment.appendChild(contentRoot.firstChild)
      }
      viewport.replaceWith(fragment)
    }

    return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`
  } catch {
    return content
  }
}

function normalizePreviewAssetUrls(doc: Document) {
  doc.querySelectorAll('img[src]').forEach((image) => {
    if (!(image instanceof HTMLImageElement)) {
      return
    }

    const src = image.getAttribute('src')
    if (!src) {
      return
    }

    const nextSrc = normalizePreviewAssetUrl(src)
    if (nextSrc !== src) {
      image.setAttribute('src', nextSrc)
    }
  })
}

function normalizePreviewAssetUrl(src: string) {
  const trimmedSrc = src.trim()
  const iconDataUrl = resolvePreviewIconDataUrl(trimmedSrc)
  if (iconDataUrl) {
    return iconDataUrl
  }

  if (!trimmedSrc || trimmedSrc.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(trimmedSrc)) {
    return src
  }

  const assetPath = trimmedSrc
    .replace(/^\.?\//, '')
    .replace(/^public\//, '')

  return PREVIEW_ICON_DATA_URLS[assetPath] ?? src
}

function resolvePreviewIconDataUrl(src: string) {
  if (!src || src.startsWith('data:') || src.startsWith('blob:')) {
    return null
  }

  const relativeAssetPath = normalizePreviewIconPath(src)
  if (relativeAssetPath) {
    return PREVIEW_ICON_DATA_URLS[relativeAssetPath] ?? null
  }

  try {
    const url = new URL(src)
    const absoluteAssetPath = normalizePreviewIconPath(url.pathname)
    return absoluteAssetPath ? (PREVIEW_ICON_DATA_URLS[absoluteAssetPath] ?? null) : null
  } catch {
    return null
  }
}

function normalizePreviewIconPath(path: string) {
  let decodedPath = path
  try {
    decodedPath = decodeURIComponent(path)
  } catch {
    decodedPath = path
  }

  const normalizedPath = decodedPath
    .split(/[?#]/, 1)[0]
    .replace(/^\.?\//, '')
    .replace(/^public\//, '')
  const iconPathIndex = normalizedPath.indexOf('icons/')
  if (iconPathIndex < 0) {
    return null
  }

  return normalizedPath.slice(iconPathIndex)
}

function injectBridgeScript(content: string) {
  const normalizedContent = normalizeInjectedPreviewContent(content)
  const previewStyle = `<style id="marble-preview-style">
html, body {
  width: 100%;
  height: 100%;
  overflow: hidden;
}
body {
  margin: 0;
  position: relative;
}
#marble-preview-viewport {
  position: fixed;
  inset: 0;
  overflow: hidden;
  background-color: #1a1a19;
}
#marble-preview-scale {
  transform-origin: top left;
  will-change: transform;
}
#marble-preview-content {
  display: block;
}
#marble-preview-content .stage {
  background: transparent !important;
}
#marble-preview-content .output-section,
#marble-preview-content .slot,
#marble-preview-content .bar-slot,
#marble-preview-content .reel-slot {
  overflow: visible !important;
}
#marble-preview-content .slot-source,
#marble-preview-content .bar-source,
#marble-preview-content .reel-source {
  max-width: min(420px, calc(100vw - 24px)) !important;
  white-space: normal !important;
  z-index: 2147483647 !important;
}
#marble-preview-content .slot-source.marble-source-below,
#marble-preview-content .bar-source.marble-source-below,
#marble-preview-content .reel-source.marble-source-below {
  bottom: auto !important;
  top: calc(100% + 8px) !important;
}
</style>`
  const bridgeScript = `<script data-marble-preview-bridge="true">${buildBridgeScript()}</script>`
  const injection = `${previewStyle}${bridgeScript}`
  if (/<\/body>/i.test(normalizedContent)) {
    return normalizedContent.replace(/<\/body>/i, `${injection}</body>`)
  }

  return `${normalizedContent}${injection}`
}

function isWorkflowPreviewMessage(data: unknown): data is WorkflowPreviewMessage {
  if (typeof data !== 'object' || data === null) {
    return false
  }

  const type = (data as Record<string, unknown>).type
  return (
    type === 'marble:select-element' ||
    type === 'marble:clear-selection' ||
    type === 'marble:html-updated' ||
    type === 'marble:context-menu' ||
    type === 'marble:focus-transform' ||
    type === 'marble:undo' ||
    type === 'marble:redo' ||
    type === 'marble:escape'
  )
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

export function WorkflowPreviewEditor({
  content,
  fileName,
  onRequestEscape,
  onHtmlChange,
  onEditApplied,
  onRequestQuickActions,
  onRequestElementEdit,
  onRequestPreviewEdit,
}: WorkflowPreviewEditorProps) {
  const normalizedContent = useMemo(() => normalizeInjectedPreviewContent(content), [content])
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const actionRequestSeqRef = useRef(0)
  const initialSrcDocRef = useRef(injectBridgeScript(normalizedContent))
  const frameReadyRef = useRef(false)
  const frameContentRef = useRef(normalizedContent)
  const [selectedNode, setSelectedNode] = useState<WorkflowPreviewSelectMessage | null>(null)
  const [menuAnchor, setMenuAnchor] = useState<ActionMenuAnchor | null>(null)
  const [menuPosition, setMenuPosition] = useState<{ x: number; y: number } | null>(null)
  const [quickActions, setQuickActions] = useState<WorkflowPreviewQuickAction[]>([])
  const [actionsLoading, setActionsLoading] = useState(false)
  const [customPromptOpen, setCustomPromptOpen] = useState(false)
  const [customPrompt, setCustomPrompt] = useState('')
  const [previewInstructionDraft, setPreviewInstructionDraft] = useState('')
  const [editBusy, setEditBusy] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    nodeId: string
    tagName: string
  } | null>(null)
  const [isFocused, setIsFocused] = useState(false)
  const focusTransformRef = useRef<string | null>(null)
  const historyRef = useRef<{ entries: string[]; index: number }>({
    entries: [normalizedContent],
    index: 0,
  })
  const isUndoRedoRef = useRef(false)

  // Track content changes in history
  useEffect(() => {
    const history = historyRef.current
    if (isUndoRedoRef.current) {
      isUndoRedoRef.current = false
      return
    }
    // New edit — truncate any forward history and push
    if (normalizedContent !== history.entries[history.index]) {
      history.entries = history.entries.slice(0, history.index + 1)
      history.entries.push(normalizedContent)
      history.index = history.entries.length - 1
    }
  }, [normalizedContent])

  const canUndo = historyRef.current.index > 0
  const canRedo = historyRef.current.index < historyRef.current.entries.length - 1

  const undo = useCallback(() => {
    const history = historyRef.current
    if (history.index <= 0) return
    history.index -= 1
    isUndoRedoRef.current = true
    onHtmlChange?.(history.entries[history.index])
  }, [onHtmlChange])

  const redo = useCallback(() => {
    const history = historyRef.current
    if (history.index >= history.entries.length - 1) return
    history.index += 1
    isUndoRedoRef.current = true
    onHtmlChange?.(history.entries[history.index])
  }, [onHtmlChange])

  const postToIframe = useCallback((payload: Record<string, unknown>) => {
    iframeRef.current?.contentWindow?.postMessage(payload, '*')
  }, [])

  useEffect(() => {
    if (!frameReadyRef.current || normalizedContent === frameContentRef.current) {
      return
    }

    postToIframe({
      type: 'marble:replace-document-html',
      html: normalizedContent,
      restoreFocusTransform: isFocused ? focusTransformRef.current : null,
    })
    frameContentRef.current = normalizedContent
  }, [isFocused, normalizedContent, postToIframe])

  const clearSelection = useCallback(
    (options?: { notifyFrame?: boolean }) => {
      actionRequestSeqRef.current += 1
      setSelectedNode(null)
      setMenuAnchor(null)
      setMenuPosition(null)
      setQuickActions([])
      setActionsLoading(false)
      setCustomPromptOpen(false)
      setCustomPrompt('')
      setEditError(null)
      setContextMenu(null)
      if (options?.notifyFrame !== false) {
        postToIframe({ type: 'marble:clear-selection' })
      }
    },
    [postToIframe],
  )

  const exitFocus = useCallback(() => {
    setIsFocused(false)
    focusTransformRef.current = null
    postToIframe({ type: 'marble:exit-focus' })
  }, [postToIframe])

  useEffect(() => {
    function handleMessage(event: MessageEvent<unknown>) {
      if (
        event.source !== iframeRef.current?.contentWindow ||
        !isWorkflowPreviewMessage(event.data)
      ) {
        return
      }

      if (event.data.type === 'marble:html-updated') {
        const nextHtml = normalizeInjectedPreviewContent(event.data.html)
        frameContentRef.current = nextHtml
        onHtmlChange?.(nextHtml)
        return
      }

      if (event.data.type === 'marble:focus-transform') {
        const transform = (event.data as Record<string, unknown>).transform
        if (typeof transform === 'string') {
          focusTransformRef.current = transform
        }
        return
      }

      if (event.data.type === 'marble:undo') {
        undo()
        return
      }

      if (event.data.type === 'marble:redo') {
        redo()
        return
      }

      if (event.data.type === 'marble:escape') {
        if (contextMenu) {
          setContextMenu(null)
        } else if (isFocused) {
          exitFocus()
        } else {
          onRequestEscape?.()
        }
        return
      }

      if (event.data.type === 'marble:context-menu') {
        const iframeBounds = iframeRef.current?.getBoundingClientRect()
        const containerBounds = containerRef.current?.getBoundingClientRect()
        if (!iframeBounds || !containerBounds) return

        const x = iframeBounds.left - containerBounds.left + event.data.clientX
        const y = iframeBounds.top - containerBounds.top + event.data.clientY

        setContextMenu({
          x,
          y,
          nodeId: event.data.nodeId,
          tagName: event.data.tagName,
        })
        return
      }

      if (event.data.type === 'marble:clear-selection') {
        clearSelection({ notifyFrame: false })
        return
      }

      const iframeBounds = iframeRef.current?.getBoundingClientRect()
      const containerBounds = containerRef.current?.getBoundingClientRect()
      if (!iframeBounds || !containerBounds) {
        return
      }

      const centerX =
        iframeBounds.left -
        containerBounds.left +
        event.data.rect.left +
        event.data.rect.width / 2
      const top = iframeBounds.top - containerBounds.top + event.data.rect.top
      const bottom = top + event.data.rect.height

      setSelectedNode(event.data)
      setMenuAnchor({ centerX, top, bottom })
      setQuickActions([])
      setActionsLoading(true)
      setEditError(null)
      setCustomPromptOpen(false)
      setCustomPrompt('')

      const requestId = ++actionRequestSeqRef.current
      void onRequestQuickActions({
        target: {
          tagName: event.data.tagName,
          textContent: event.data.textContent,
          outerHTML: event.data.outerHTML,
        },
      })
        .then((result) => {
          if (requestId !== actionRequestSeqRef.current) {
            return
          }
          setQuickActions(result.actions)
        })
        .catch(() => {
          if (requestId !== actionRequestSeqRef.current) {
            return
          }
          setQuickActions([])
          setEditError('Could not load quick ideas for this part.')
        })
        .finally(() => {
          if (requestId === actionRequestSeqRef.current) {
            setActionsLoading(false)
          }
        })
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [clearSelection, onHtmlChange, onRequestQuickActions, undo, redo, contextMenu, isFocused, exitFocus, onRequestEscape])

  useLayoutEffect(() => {
    if (!menuAnchor || !containerRef.current) {
      return
    }

    const containerBounds = containerRef.current.getBoundingClientRect()
    const menuWidth = menuRef.current?.offsetWidth ?? 360
    const menuHeight = menuRef.current?.offsetHeight ?? 48
    const padding = 12
    const x = clamp(
      menuAnchor.centerX,
      menuWidth / 2 + padding,
      containerBounds.width - menuWidth / 2 - padding,
    )

    const topY = menuAnchor.top - menuHeight - 12
    const y =
      topY >= padding
        ? topY
        : clamp(menuAnchor.bottom + 12, padding, containerBounds.height - menuHeight - padding)

    setMenuPosition({ x, y })
  }, [menuAnchor, quickActions, actionsLoading, customPromptOpen, editBusy])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (contextMenu) {
          setContextMenu(null)
        } else if (isFocused) {
          exitFocus()
        } else {
          onRequestEscape?.()
        }
        return
      }
      const isCtrlOrCmd = event.metaKey || event.ctrlKey
      if (isCtrlOrCmd && event.key === 'z' && !event.shiftKey) {
        event.preventDefault()
        undo()
      } else if (
        (isCtrlOrCmd && event.key === 'z' && event.shiftKey) ||
        (isCtrlOrCmd && event.key === 'y')
      ) {
        event.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [contextMenu, isFocused, exitFocus, undo, redo, onRequestEscape])

  useEffect(() => {
    setSelectedNode(null)
    setMenuAnchor(null)
    setMenuPosition(null)
    setQuickActions([])
    setActionsLoading(false)
    setCustomPromptOpen(false)
    setCustomPrompt('')
    setEditBusy(false)
    setEditError(null)
    setContextMenu(null)
    actionRequestSeqRef.current += 1
  }, [normalizedContent])

  const runAction = useCallback(
    async (instruction: string) => {
      if (!selectedNode || !instruction.trim()) {
        return
      }

      setEditBusy(true)
      setEditError(null)

      try {
        const result = await onRequestElementEdit({
          instruction: instruction.trim(),
          currentHtml: content,
          target: {
            tagName: selectedNode.tagName,
            textContent: selectedNode.textContent,
            outerHTML: selectedNode.outerHTML,
          },
        })

        if (result.scope === 'preview') {
          onEditApplied?.({
            instruction: instruction.trim(),
            scope: result.scope,
            target: {
              tagName: selectedNode.tagName,
              textContent: selectedNode.textContent,
              outerHTML: selectedNode.outerHTML,
            },
          })
          clearSelection()
          onHtmlChange?.(result.html)
          return
        }

        onEditApplied?.({
          instruction: instruction.trim(),
          scope: result.scope,
          target: {
            tagName: selectedNode.tagName,
            textContent: selectedNode.textContent,
            outerHTML: selectedNode.outerHTML,
          },
        })
        postToIframe({
          type: 'marble:apply-element-html',
          nodeId: selectedNode.nodeId,
          html: result.scope === 'remove' ? '' : result.html,
        })
        clearSelection({ notifyFrame: false })
      } catch (error) {
        setEditError(error instanceof Error ? error.message : 'Could not update this part.')
      } finally {
        setEditBusy(false)
      }
    },
    [
      clearSelection,
      content,
      onEditApplied,
      onHtmlChange,
      onRequestElementEdit,
      postToIframe,
      selectedNode,
    ],
  )

  const runPreviewInstruction = useCallback(async () => {
    const instruction = previewInstructionDraft.trim()
    if (!instruction) {
      return
    }

    setEditBusy(true)
    setEditError(null)
    clearSelection()

    try {
      const result = await onRequestPreviewEdit({
        instruction,
        currentHtml: content,
      })
      onEditApplied?.({
        instruction,
        scope: 'preview',
        target: {
          tagName: 'document',
          textContent: 'Whole preview',
          outerHTML: content,
        },
      })
      clearSelection()
      setPreviewInstructionDraft('')
      onHtmlChange?.(result.html)
    } catch (error) {
      setEditError(error instanceof Error ? error.message : 'Could not update this preview.')
    } finally {
      setEditBusy(false)
    }
  }, [
    clearSelection,
    content,
    onEditApplied,
    onHtmlChange,
    onRequestPreviewEdit,
    previewInstructionDraft,
  ])

  if (!content.trim()) {
    return (
      <div className="flex h-full min-h-[220px] items-center justify-center px-4 py-6 text-center text-xs text-[#788390]">
        HTML preview is unavailable for this file.
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className="relative flex h-full min-h-0 flex-col bg-white"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !editBusy) {
          clearSelection()
        }
      }}
    >
      {editError ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-end p-3">
          <div className="pointer-events-auto rounded-lg border border-red-400/20 bg-[rgba(36,17,18,0.88)] px-3 py-1.5 text-[11px] text-red-200">
            {editError}
          </div>
        </div>
      ) : null}

      {selectedNode && menuPosition ? (
        <div
          className="absolute inset-0 z-25"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !editBusy) {
              clearSelection()
            }
          }}
        >
          <div
            ref={menuRef}
            className="absolute flex max-w-[min(540px,calc(100%-24px))] flex-wrap items-center gap-1.5 rounded-[14px] border border-[#2a2d35] bg-[#1a1d24] p-1.5 shadow-[0_12px_34px_rgba(0,0,0,0.6)]"
            style={{
              left: menuPosition.x,
              top: menuPosition.y,
              transform: 'translateX(-50%)',
            }}
            onMouseDown={(event) => event.stopPropagation()}
          >
            {actionsLoading ? (
              <div className="flex items-center gap-2 px-3 py-2 text-[11px] text-[#95a1ae]">
                <LoaderCircle className="size-3.5 animate-spin" />
                Thinking of quick ideas...
              </div>
            ) : (
              <>
                {quickActions.map((action, index) => (
                  <button
                    key={`${action.label}-${index}`}
                    type="button"
                    disabled={editBusy}
                    onClick={() => {
                      if (action.type === 'custom') {
                        setCustomPrompt(action.prompt)
                        setCustomPromptOpen(true)
                        return
                      }
                      void runAction(action.prompt)
                    }}
                    className="rounded-[10px] px-3 py-2 text-[12px] text-[#c8d0d8] transition hover:bg-[#272a33] hover:text-white disabled:opacity-50"
                  >
                    {action.label}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={editBusy}
                  onClick={() => {
                    setCustomPrompt('')
                    setCustomPromptOpen(true)
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[10px] px-3 py-2 text-[12px] text-[#9fd7ff] transition hover:bg-[#1f2630] hover:text-white disabled:opacity-50"
                >
                  <PencilLine className="size-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  disabled={editBusy}
                  onClick={() => {
                    onEditApplied?.({
                      instruction: 'Remove this element entirely.',
                      scope: 'remove',
                      target: {
                        tagName: selectedNode.tagName,
                        textContent: selectedNode.textContent,
                        outerHTML: selectedNode.outerHTML,
                      },
                    })
                    postToIframe({
                      type: 'marble:apply-element-html',
                      nodeId: selectedNode.nodeId,
                      html: '',
                    })
                    clearSelection({ notifyFrame: false })
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[10px] px-3 py-2 text-[12px] text-[#f2a7a0] transition hover:bg-[#2f1f23] hover:text-[#ffd2cc] disabled:opacity-50"
                >
                  <Trash2 className="size-3.5" />
                  Delete
                </button>
              </>
            )}
          </div>
        </div>
      ) : null}

      {customPromptOpen ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[rgba(24,27,33,0.96)] p-4 shadow-[0_18px_60px_rgba(0,0,0,0.55)]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[12px] font-medium text-[#d8dde3]">Shape this part</p>
                <p className="mt-1 text-[11px] leading-5 text-[#8894a0]">
                  Give Marble a direct instruction for the selected element.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomPromptOpen(false)}
                className="rounded-md p-1 text-[#7f8a95] transition hover:bg-white/8 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            <textarea
              value={customPrompt}
              onChange={(event) => setCustomPrompt(event.target.value)}
              className="mt-3 h-24 w-full resize-none rounded-xl border border-white/10 bg-[rgba(12,15,20,0.9)] px-3 py-2 text-[12px] text-[#dce2e8] outline-none transition focus:border-[#f97316]/50"
              placeholder="Change the subreddit to r/design and make the output reflect it..."
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCustomPromptOpen(false)}
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] text-[#b3bec9] transition hover:bg-white/8"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!customPrompt.trim() || editBusy}
                onClick={() => {
                  void runAction(customPrompt)
                  setCustomPromptOpen(false)
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#f97316] px-3 py-1.5 text-[11px] font-medium text-[#17120d] transition hover:bg-[#fb923c] disabled:opacity-50"
              >
                {editBusy ? <LoaderCircle className="size-3 animate-spin" /> : null}
                Apply
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {contextMenu ? (
        <div
          className="absolute inset-0 z-30"
          onMouseDown={() => setContextMenu(null)}
        >
          <div
            className="absolute min-w-[140px] rounded-lg border border-[#2a2d35] bg-[#1a1d24] py-1 shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                postToIframe({ type: 'marble:focus-element', nodeId: contextMenu.nodeId })
                setIsFocused(true)
                setContextMenu(null)
                clearSelection({ notifyFrame: true })
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[12px] text-[#c8d0d8] transition hover:bg-[#272a33] hover:text-white"
            >
              <Maximize2 className="size-3.5" />
              Focus
            </button>
          </div>
        </div>
      ) : null}

      {!isFocused ? (
        <div
          className="pointer-events-none absolute inset-x-4 bottom-4 z-20 flex justify-center pl-24"
          onMouseDown={(event) => event.stopPropagation()}
        >
          <div className="pointer-events-auto w-full max-w-[960px]">
            <form
              className="flex w-full items-center gap-2 rounded-full border border-[#2a2d35] bg-[rgba(18,22,28,0.92)] px-4 py-3 shadow-[0_12px_34px_rgba(0,0,0,0.42)] backdrop-blur"
              onSubmit={(event) => {
                event.preventDefault()
                void runPreviewInstruction()
              }}
            >
              {editBusy && !selectedNode && !customPromptOpen ? (
                <LoaderCircle className="size-4 shrink-0 animate-spin text-[#7aacca]" />
              ) : null}
              <input
                value={previewInstructionDraft}
                onChange={(event) => {
                  setPreviewInstructionDraft(event.target.value)
                  setEditError(null)
                }}
                placeholder="Edit the whole preview..."
                disabled={editBusy}
                className="min-w-0 flex-1 bg-transparent text-[14px] text-[#d0d6dd] placeholder:text-[#788390] outline-none"
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.preventDefault()
                    event.stopPropagation()
                    setPreviewInstructionDraft('')
                  }
                }}
              />
              <button
                type="submit"
                disabled={!previewInstructionDraft.trim() || editBusy}
                className={`inline-flex h-7 shrink-0 items-center justify-center rounded-full bg-[#2f4554] px-3 text-[11px] font-medium text-[#dce9f2] transition hover:bg-[#3a5568] disabled:opacity-40 ${
                  previewInstructionDraft.trim() ? 'visible' : 'invisible'
                }`}
              >
                Go
              </button>
            </form>
          </div>
        </div>
      ) : null}

      <div className="absolute bottom-4 left-4 z-20 flex items-center overflow-hidden rounded-lg border border-[#e0e0e0] bg-white shadow-[0_2px_8px_rgba(0,0,0,0.08)]">
        <button
          type="button"
          disabled={!canUndo}
          onClick={undo}
          title="Undo (Ctrl+Z)"
          className="px-2.5 py-2 text-[#1b1b1f] transition hover:bg-[#f0f0f0] disabled:text-[#ccc] disabled:hover:bg-transparent"
        >
          <svg aria-hidden="true" focusable="false" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" className="size-4"><path d="M7.5 10.833 4.167 7.5 7.5 4.167M4.167 7.5h9.166a3.333 3.333 0 0 1 0 6.667H12.5" strokeWidth="1.25" /></svg>
        </button>
        <button
          type="button"
          disabled={!canRedo}
          onClick={redo}
          title="Redo (Ctrl+Shift+Z)"
          className="px-2.5 py-2 text-[#1b1b1f] transition hover:bg-[#f0f0f0] disabled:text-[#ccc] disabled:hover:bg-transparent"
        >
          <svg aria-hidden="true" focusable="false" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" className="size-4"><path d="M12.5 10.833 15.833 7.5 12.5 4.167M15.833 7.5H6.667a3.333 3.333 0 1 0 0 6.667H7.5" strokeWidth="1.25" /></svg>
        </button>
      </div>
      {isFocused ? (
        <div className="absolute bottom-4 left-1/2 z-20 -translate-x-1/2">
          <button
            type="button"
            onClick={exitFocus}
            className="flex items-center gap-1.5 rounded-lg border border-[#e0e0e0] bg-white px-3 py-2 text-[12px] text-[#1b1b1f] shadow-[0_2px_8px_rgba(0,0,0,0.08)] transition hover:bg-[#f0f0f0]"
          >
            <X className="size-3.5" />
            Exit focus
          </button>
        </div>
      ) : null}

      <iframe
        ref={iframeRef}
        title={fileName}
        sandbox="allow-scripts"
        srcDoc={initialSrcDocRef.current}
        className="h-full min-h-[320px] w-full border-0 bg-white"
        onLoad={() => {
          frameReadyRef.current = true
          postToIframe({
            type: 'marble:replace-document-html',
            html: normalizedContent,
            restoreFocusTransform: isFocused ? focusTransformRef.current : null,
          })
          frameContentRef.current = normalizedContent
        }}
      />
    </div>
  )
}
