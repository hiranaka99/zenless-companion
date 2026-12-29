import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { DiscStage } from '@zenless-companion/zzz/db-ui'
import type { IDisc } from '@zenless-companion/zzz/schema'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

export function FarmingLink({
  agent,
  disc,
  stage,
  children,
}: {
  agent: CharacterKey
  disc: IDisc
  stage?: DiscStage['id']
  children?: string
}) {
  const { t } = useTranslation(['page_plan', 'charNames_gen'])
  // Keep the example separate from the guide filters. Other slots, sets and
  // watched Agents can benefit from a run at the same stage.
  const params = new URLSearchParams({
    view: 'farming',
    hunt: agent,
    example: [disc.setKey, disc.slotKey, disc.mainStatKey].join('.'),
  })
  if (stage) params.set('stage', stage)
  else params.set('agent', agent)
  const name = t(`charNames_gen:${agent}`)
  return (
    <Link
      to={`/discs?${params}`}
      className="inline-flex min-h-11 items-center text-primary underline underline-offset-4 md:min-h-7 pointer-coarse:min-h-11"
      aria-label={
        stage
          ? t('discHunts.atStage', {
              stage: t(`discLocations.stages.${stage}`),
              name,
            })
          : t('discHunts.forAgent', { name })
      }
    >
      {children ?? t('discHunts.open')}
    </Link>
  )
}
