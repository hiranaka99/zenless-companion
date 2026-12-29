import type {
  CharacterKey,
  DiscMainStatKey,
} from '@zenless-companion/zzz/consts'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { discStatName } from '@zenless-companion/zzz/ui/disc'
import {
  useDiscTrials,
  useDiscWatches,
} from '@zenless-companion/zzz/ui/disc-advice'
import { useTranslation } from 'react-i18next'

type Props = {
  agent: CharacterKey
  /** A stat that every matching piece would already have as its main stat. */
  main?: DiscMainStatKey
}

export function TrialSubstats({ agent, main }: Props) {
  const { t, i18n } = useTranslation('disc')
  const { status, useful, leftOut, recommended } = useDiscTrials(agent)
  const { missing } = useDiscWatches()
  if (missing.has(agent)) return t('goalWatch.noTrial')
  if (status !== 'done' && status !== 'partial')
    return t(`farming.rolls.${status}`)
  const list = getListFormat(i18n.resolvedLanguage, { type: 'unit' })
  const stats = useful.filter((key) => key !== main)
  return (
    <>
      <p>{list.format(stats.map(discStatName)) || t('farming.rolls.none')}</p>
      <p className="text-sm text-muted-foreground">
        {t(recommended ? 'farming.rolls.recommended' : 'farming.rolls.saved')}
        {leftOut && leftOut !== main && (
          <> {t('farming.rolls.skipped', { stat: discStatName(leftOut) })}</>
        )}
        {status === 'partial' && <> {t('farming.rolls.partial')}</>}
      </p>
    </>
  )
}
