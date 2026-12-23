import { Moon, Sun } from 'lucide-react'

export type AppearanceMode = 'light' | 'dark'

type AppearanceModeToggleProps = {
  mode: AppearanceMode
  onChange: (mode: AppearanceMode) => void
  disabled?: boolean
}

const APPEARANCE_OPTIONS: {
  mode: AppearanceMode
  label: string
  Icon: typeof Sun
}[] = [
  { mode: 'light', label: 'Light appearance', Icon: Sun },
  { mode: 'dark', label: 'Dark appearance', Icon: Moon },
]

export function AppearanceModeToggle({
  mode,
  onChange,
  disabled = false,
}: AppearanceModeToggleProps) {
  return (
    <div
      role="group"
      aria-label="Appearance"
      className={`inline-flex shrink-0 items-center gap-0.5 rounded-full border border-white/10 p-0.5 ${
        disabled ? 'opacity-40' : ''
      }`}
    >
      {APPEARANCE_OPTIONS.map(({ mode: optionMode, label, Icon }) => {
        const selected = mode === optionMode
        return (
          <button
            key={optionMode}
            type="button"
            aria-label={label}
            aria-pressed={selected}
            title={label}
            disabled={disabled}
            onClick={() => {
              if (!selected) {
                onChange(optionMode)
              }
            }}
            className={`grid size-7 place-items-center rounded-full transition ${
              selected
                ? 'bg-white/10 text-[#eef3f7]'
                : 'text-[#8fa1b0] hover:bg-white/8 hover:text-[#eef3f7]'
            } disabled:cursor-default disabled:hover:bg-transparent`}
          >
            <Icon className="size-3.5" />
          </button>
        )
      })}
    </div>
  )
}
