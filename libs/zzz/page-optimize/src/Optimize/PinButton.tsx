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

/** Compares all other builds of both lists with this one, or says that they are. */
export function PinButton({
  pin,
  name,
  isPinned,
  onPin,
}: {
  pin: Pin
  name: string
  isPinned: boolean
  onPin: (pin: Pin) => void
}) {
  const { t } = useTranslation('page_optimize')
  return (
    <IconButton
      id={isPinned ? pinnedButtonId : undefined}
      label={t(isPinned ? 'pinnedBuild' : 'pinBuild', { name })}
      className={cn(
        'w-auto! px-2',
        isPinned && 'cursor-default! hover:bg-transparent!'
      )}
      aria-disabled={isPinned}
      onClick={() => {
        if (!isPinned) startTransition(() => onPin(pin))
      }}
    >
      <PinIcon className={cn(isPinned && 'fill-current text-primary')} />
      {t(isPinned ? 'results.baseline' : 'baseline')}
    </IconButton>
  )
}
