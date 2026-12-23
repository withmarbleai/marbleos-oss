import { FileCode, Image as ImageIcon } from 'lucide-react'

import type { AppIconName } from './apps-panel-model'

const ICON_MAP = {
  image: ImageIcon,
  'file-code': FileCode,
} satisfies Record<AppIconName, typeof ImageIcon>

export function AppGroupIcon({
  name,
  iconUrl,
  iconName,
  className,
}: {
  name: string
  iconUrl: string
  iconName?: AppIconName
  className: string
}) {
  const Icon = iconName ? ICON_MAP[iconName] : null

  if (Icon) {
    return (
      <span
        role="img"
        aria-label={name}
        title={name}
        className={`inline-flex shrink-0 items-center justify-center border border-white/10 bg-white/5 text-[#8dadb8] ${className}`}
      >
        <Icon className="size-[70%]" strokeWidth={1.75} />
      </span>
    )
  }

  return <img src={iconUrl} alt={name} className={className} />
}
