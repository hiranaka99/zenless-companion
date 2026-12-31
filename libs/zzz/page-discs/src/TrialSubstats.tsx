import type {
  CharacterKey,
  DiscMainStatKey,
  DiscSubStatKey,
} from '@zenless-companion/zzz/consts'
import type { DiscGuide } from '@zenless-companion/zzz/stats/recommended-discs'
import { DiscStat, DiscStatList } from '@zenless-companion/zzz/ui/disc'
import {
  useDiscTrials,
  useDiscWatches,
} from '@zenless-companion/zzz/ui/disc-advice'
import { Trans, useTranslation } from 'react-i18next'
import { GuideEditor } from './GuideEditor'

type Props = {
  picks?: DiscGuide
  agent: CharacterKey
  selected?: DiscSubStatKey[]
  /** A stat that every matching piece would already have as its main stat. */
  main?: DiscMainStatKey
}

export function TrialSubstats({ agent, main, selected, picks }: Props) {
  const { t } = useTranslation('disc')
  const { status, useful, leftOut, recommended } = useDiscTrials(agent)
  const { missing } = useDiscWatches()
  if (selected) {
    const stats = selected.filter((key) => key !== main)
    return (
      <>
        <p>{stats.length ? <DiscStatList stats={stats} /> : t('guide.none')}</p>
        <p className="text-sm text-muted-foreground">{t('guide.manual')}</p>
      </>
    )
  }
  if (missing.has(agent)) return t('goalWatch.noTrial')
  if (status === 'noDiscs' && picks)
    return (
      <>
        <p>{t('farming.rolls.noDiscs')}</p>
        <GuideEditor agent={agent} picks={picks} manual />
      </>
    )
  if (status !== 'done' && status !== 'partial')
    return t(`farming.rolls.${status}`)
  const stats = useful.filter((key) => key !== main)
  return (
    <>
      <p>
        {stats.length ? (
          <DiscStatList stats={stats} />
        ) : (
          t('farming.rolls.none')
        )}
      </p>
      <p className="text-sm text-muted-foreground">
        {t(recommended ? 'farming.rolls.recommended' : 'farming.rolls.saved')}
        {leftOut && leftOut !== main && (
          <>
            {' '}
            <Trans
              t={t}
              i18nKey="farming.rolls.skipped"
              components={{ stat: <DiscStat statKey={leftOut} /> }}
            />
          </>
        )}
        {status === 'partial' && <> {t('farming.rolls.partial')}</>}
      </p>
    </>
  )
}
