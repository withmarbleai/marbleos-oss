import { createPortal } from 'react-dom'

export function TalkToolTooltip({
  title,
  description,
  shortcut,
  anchorElement,
  placement = 'left',
  compact = false,
}: {
  title: string
  description?: string
  shortcut?: string
  anchorElement: HTMLElement
  placement?: 'left' | 'right' | 'top'
  compact?: boolean
}) {
  if (typeof document === 'undefined') {
    return null
  }

  const anchorRect = anchorElement.getBoundingClientRect()
  const palette = window.getComputedStyle(anchorElement)
  const backgroundColor = palette
    .getPropertyValue('--talk-tool-button-background')
    .trim()
  const borderColor = palette
    .getPropertyValue('--talk-widget-border')
    .trim()
  const titleColor = palette
    .getPropertyValue('--talk-widget-heading-text')
    .trim()
  const descriptionColor = palette
    .getPropertyValue('--talk-widget-control-text')
    .trim()
  const shadowColor = palette
    .getPropertyValue('--talk-foreground-shadow')
    .trim()
  const titleOnly = !description
  const onLeft = placement === 'left'
  const onTop = placement === 'top'

  return createPortal(
    <div
      role="tooltip"
      className={`pointer-events-none fixed z-[9999] border ${
        titleOnly
          ? 'whitespace-nowrap rounded-lg px-3 py-2'
          : compact
          ? 'min-w-[150px] rounded-lg px-4 py-3'
          : 'w-[260px] rounded-md px-[25px] py-4'
      }`}
      style={{
        left: onTop
          ? `${anchorRect.left + anchorRect.width / 2}px`
          : onLeft
            ? `${anchorRect.left - 8}px`
            : `${anchorRect.right + 8}px`,
        top: onTop
          ? `${anchorRect.top - 8}px`
          : `${anchorRect.top + anchorRect.height / 2}px`,
        transform: onTop
          ? 'translate(-50%, -100%)'
          : onLeft
            ? 'translate(-100%, -50%)'
            : 'translateY(-50%)',
        backgroundColor,
        borderColor,
        boxShadow: `0 18px 44px ${shadowColor}`,
      }}
    >
      <div className="flex items-center gap-2">
        <p
          className={`font-semibold ${
            titleOnly ? 'text-xs leading-4' : 'text-[13px] leading-5'
          }`}
          style={{ color: titleColor }}
        >
          {title}
        </p>
        {shortcut ? (
          <kbd className="grid h-[18px] min-w-[26px] place-items-center rounded-[5px] bg-[#22282a] px-1.5 text-[9px] font-medium leading-none text-[#e8ecec] shadow-sm">
            {shortcut}
          </kbd>
        ) : null}
      </div>
      {description ? (
        <p
          className={`${compact ? 'mt-1' : 'mt-2'} text-[12px] leading-5`}
          style={{ color: descriptionColor }}
        >
          {description}
        </p>
      ) : null}
      <span
        className={`absolute rotate-45 border ${
          titleOnly ? 'size-2' : 'size-2.5'
        } ${
          onTop
            ? `${
                titleOnly ? 'bottom-[-4px]' : 'bottom-[-5px]'
              } left-1/2 -translate-x-1/2 border-l-0 border-t-0`
            : onLeft
              ? 'right-[-5px] top-1/2 -translate-y-1/2 border-b-0 border-l-0'
              : 'left-[-5px] top-1/2 -translate-y-1/2 border-r-0 border-t-0'
        }`}
        style={{ backgroundColor, borderColor }}
      />
    </div>,
    document.body,
  )
}
