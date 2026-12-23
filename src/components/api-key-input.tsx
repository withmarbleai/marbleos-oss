import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'

export function ApiKeyInput({
  value,
  onChange,
  placeholder,
  inputLabel,
  className = 'mt-3',
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  inputLabel: string
  className?: string
}) {
  const [isVisible, setIsVisible] = useState(false)

  return (
    <div className={`relative ${className}`}>
      <input
        type={isVisible ? 'text' : 'password'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={inputLabel}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="w-full rounded-xl border border-white/8 bg-black/20 px-3 py-3 pr-11 text-sm text-[#e4e8ed] placeholder:text-[#5a6575] focus:outline-none focus:ring-1 focus:ring-[#7aacca]/40"
      />
      <button
        type="button"
        onClick={() => setIsVisible((current) => !current)}
        aria-label={isVisible ? `Hide ${inputLabel}` : `Show ${inputLabel}`}
        aria-pressed={isVisible}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#7e909f] transition hover:text-[#e4e8ed] focus:outline-none"
      >
        {isVisible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  )
}
