import { cn } from 'cn'
import { PinIcon } from 'lucide-react'
import { startTransition } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton } from './IconButton'

/** Names a build of either list. A rank belongs to one Search. */
export type Pin =
  | { list: 'results'; buildDate: number; index: number }
  | { list: 'saved'; id: string }

export const pinnedButtonId = 'opt-pinned-build'

/** Compares all other builds of both lists with this one, or stops doing so. */
export function PinButton({
  pin,
  name,
  isPinned,
  onPin,
}: {
  pin: Pin
  name: string
  isPinned: boolean
  onPin: (pin: Pin | undefined) => void
}) {
  const { t } = useTranslation('page_optimize')
  return (
    <IconButton
      id={isPinned ? pinnedButtonId : undefined}
      label={t(isPinned ? 'unpinBuild' : 'pinBuild', { name })}
      className="w-auto! px-2"
      aria-pressed={isPinned}
      onClick={() => startTransition(() => onPin(isPinned ? undefined : pin))}
    >
      <PinIcon className={cn(isPinned && 'fill-current text-primary')} />
      {t(isPinned ? 'clearBaseline' : 'baseline')}
    </IconButton>
  )
}
