import { useLayoutEffect, useRef, type CSSProperties } from 'react'

// Side-layout captions anchor in the column under the Tools/Files widgets.
// Draft tasks use it when the same caption does not fit below the task stage.
export const TALK_REPLY_CAPTION_SIDE_WIDTH_PX = 344
export const TALK_REPLY_CAPTION_SIDE_INSET_PX = 28

type TalkReplyCaptionLayout = 'overlay' | 'side'

type TalkReplyCaptionProps = {
  thinking: boolean
  latestReply: string
  replyVisible: boolean
  replySeq: number
  bottomOffsetPx?: number
  topOffsetPx?: number | null
  maxWidthPx?: number | null
  maxHeightPx?: number | null
  pointerPassthrough?: boolean
  layout?: TalkReplyCaptionLayout
  onHeightChange?: (heightPx: number) => void
}

function TalkReplyLoadingIndicator() {
  return (
    <div
      role="status"
      aria-label="Marble is thinking"
      className="flex items-center gap-[7px] rounded-full border border-white/8 bg-[rgba(18,22,28,0.58)] px-4 py-3 shadow-[0_18px_50px_rgba(0,0,0,0.24)] backdrop-blur-xl"
    >
      {Array.from({ length: 3 }, (_, index) => (
        <div
          key={index}
          className="size-2 animate-pulse rounded-full bg-[color:var(--talk-accent-dot)]"
          style={{ animationDelay: `${index * 180}ms` }}
        />
      ))}
    </div>
  )
}

export function TalkReplyCaption({
  thinking,
  latestReply,
  replyVisible,
  replySeq,
  bottomOffsetPx = 0,
  topOffsetPx = null,
  maxWidthPx = null,
  maxHeightPx = null,
  pointerPassthrough = false,
  layout = 'overlay',
  onHeightChange,
}: TalkReplyCaptionProps) {
  const captionContainerRef = useRef<HTMLDivElement | null>(null)
  const captionInteractive = replyVisible && !pointerPassthrough
  const sideLayout = layout === 'side'
  const hiddenCaption =
    latestReply && !replyVisible && !thinking

  const captionCardStyle: CSSProperties | undefined =
    maxWidthPx === null ? undefined : { maxWidth: maxWidthPx }
  const captionContentStyle: CSSProperties | undefined =
    maxHeightPx === null
      ? undefined
      : {
          maxHeight: maxHeightPx,
          boxSizing: 'border-box',
          overflowY: 'auto',
          scrollbarWidth: 'thin',
        }

  const caption = hiddenCaption ? null : thinking ? (
    <TalkReplyLoadingIndicator />
  ) : latestReply ? (
    <div
      className={`relative w-full max-w-[640px] overflow-visible rounded-[24px] border border-[color:var(--talk-caption-border)] bg-[color:var(--talk-caption-background)] shadow-[0_0_18px_var(--talk-accent-glow),inset_0_0_0_1px_rgba(255,255,255,0.035)] backdrop-blur-2xl transition-opacity duration-1000 ${
        captionInteractive
          ? 'pointer-events-auto select-text'
          : 'pointer-events-none'
      } ${
        replyVisible ? 'opacity-100' : 'opacity-0'
      }`}
      style={captionCardStyle}
    >
      <div
        className="relative z-10 flex items-start gap-3 px-6 py-4"
        style={captionContentStyle}
      >
        <p
          key={replySeq}
          className="marble-fade-in text-[15px] font-medium leading-7 text-[color:var(--talk-caption-text)]"
        >
          {latestReply}
        </p>
      </div>
    </div>
  ) : null

  useLayoutEffect(() => {
    const element = captionContainerRef.current
    if (!onHeightChange) {
      return
    }
    if (!element) {
      onHeightChange(0)
      return
    }

    const updateHeight = () => {
      onHeightChange(Math.ceil(element.getBoundingClientRect().height))
    }
    updateHeight()
    const resizeObserver = new ResizeObserver(updateHeight)
    resizeObserver.observe(element)

    return () => resizeObserver.disconnect()
  }, [
    latestReply,
    layout,
    maxHeightPx,
    maxWidthPx,
    onHeightChange,
    replyVisible,
    thinking,
  ])

  if (!caption) {
    return null
  }

  if (sideLayout) {
    const sidePositionStyle: CSSProperties =
      topOffsetPx === null
        ? { bottom: bottomOffsetPx }
        : { top: topOffsetPx }

    return (
      <div
        ref={captionContainerRef}
        className="pointer-events-none absolute z-[45] flex flex-col items-end"
        style={{
          right: TALK_REPLY_CAPTION_SIDE_INSET_PX,
          ...sidePositionStyle,
          width: maxWidthPx ?? TALK_REPLY_CAPTION_SIDE_WIDTH_PX,
        }}
      >
        {caption}
      </div>
    )
  }

  return (
    <div
      ref={captionContainerRef}
      className="pointer-events-none absolute inset-x-0 z-[45] flex flex-col items-center px-8"
      style={{ bottom: bottomOffsetPx }}
    >
      {caption}
    </div>
  )
}
