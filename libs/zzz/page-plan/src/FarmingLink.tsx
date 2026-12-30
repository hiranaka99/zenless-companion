import type { CharacterKey, DiscSetKey } from '@zenless-companion/zzz/consts'
import type { IDisc } from '@zenless-companion/zzz/schema'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

export function FarmingLink({
  agent,
  disc,
  paired,
  children,
}: {
  agent: CharacterKey
  disc: IDisc
  paired?: DiscSetKey
  children?: string
}) {
  const { t } = useTranslation(['page_plan', 'charNames_gen', 'discNames_gen'])
  // Other slots and watched Agents can benefit from either drop.
  const params = new URLSearchParams({
    view: 'farming',
    hunt: agent,
    example: [disc.setKey, disc.slotKey, disc.mainStatKey].join('.'),
  })
  if (paired) {
    params.set('set', disc.setKey)
    params.set('paired', paired)
  } else params.set('agent', agent)
  const name = t(`charNames_gen:${agent}`)
  return (
    <Link
      to={`/discs?${params}`}
      className="inline-flex min-h-11 items-center text-primary underline underline-offset-4 md:min-h-7 pointer-coarse:min-h-11"
      aria-label={
        paired
          ? t('discHunts.forPair', {
              set: t(`discNames_gen:${disc.setKey}`),
              paired: t(`discNames_gen:${paired}`),
              name,
            })
          : t('discHunts.forAgent', { name })
      }
    >
      {children ?? t('discHunts.open')}
    </Link>
  )
}
