import { ArrowDown } from 'lucide-react'

export function JumpToLatestButton({
  visible,
  onClick,
}: {
  visible: boolean
  onClick: () => void
}) {
  return (
    <div className="pointer-events-none relative z-10 h-0 shrink-0">
      <button
        type="button"
        aria-label="Jump to latest message"
        title="Jump to latest message"
        data-focus-composer-on-type="true"
        onClick={onClick}
        className={`pointer-events-auto absolute left-1/2 top-0 flex size-10 -translate-x-1/2 -translate-y-[calc(100%+10px)] items-center justify-center rounded-full border border-white/10 bg-[rgba(18,22,28,0.92)] text-[#d0d6dd] shadow-[0_14px_32px_rgba(0,0,0,0.34)] backdrop-blur-xl transition hover:border-[#7aacca]/35 hover:bg-[rgba(30,38,46,0.96)] hover:text-[#f2f6f8] ${
          visible
            ? 'scale-100 opacity-100'
            : 'pointer-events-none scale-95 opacity-0'
        }`}
      >
        <ArrowDown className="size-[18px]" strokeWidth={2} />
      </button>
    </div>
  )
}
