const SCROLL_TO_LATEST_BOTTOM_THRESHOLD_PX = 24

export function getScrollAreaBottomScrollTop(scrollArea: HTMLDivElement) {
  return Math.max(0, scrollArea.scrollHeight - scrollArea.clientHeight)
}

export function isScrollAreaScrolledToBottom(scrollArea: HTMLDivElement) {
  return (
    getScrollAreaBottomScrollTop(scrollArea) - scrollArea.scrollTop <=
    SCROLL_TO_LATEST_BOTTOM_THRESHOLD_PX
  )
}
