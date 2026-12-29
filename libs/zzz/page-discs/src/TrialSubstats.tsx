import type {
  CharacterKey,
  DiscMainStatKey,
} from '@zenless-companion/zzz/consts'
import { ValidatedTeams } from '@zenless-companion/zzz/db-ui/validated-teams'
import { useUsefulSubstats } from '@zenless-companion/zzz/formula-ui/upgrades'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { discStatName } from '@zenless-companion/zzz/ui/disc'
import { useTranslation } from 'react-i18next'

type Props = {
  agent: CharacterKey
  /** A stat that every matching piece would already have as its main stat. */
  main?: DiscMainStatKey
}

export function TrialSubstats(props: Props) {
  return (
    <ValidatedTeams>
      <Rolls {...props} />
    </ValidatedTeams>
  )
}

function Rolls({ agent, main }: Props) {
  const { t, i18n } = useTranslation('disc')
  const { status, useful, leftOut, recommended } = useUsefulSubstats(agent)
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
