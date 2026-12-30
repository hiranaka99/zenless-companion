import {
  activeConditionals,
  getMainCharacterKey,
  getTeamTarget,
  isEnemyStunned,
  isStunnedConditional,
  type Team,
  teamCharacterKeys,
} from '@zenless-companion/zzz/db'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { optimizeAddress } from '@zenless-companion/zzz/util'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

/** The squad and enemy of the stats and damage, which Optimize sets. */
export function SetupSummary({ team }: { team: Team }) {
  const { t, i18n } = useTranslation([
    'page_characters',
    'charNames_gen',
    'bangbooNames_gen',
  ])
  const key = getMainCharacterKey(team)
  const { conditionals, bonusStats } = getTeamTarget(team).settings
  const teammates = teamCharacterKeys(team).filter((member) => member !== key)
  const on = activeConditionals(team).filter(
    (conditional) => !isStunnedConditional(conditional)
  ).length
  const bonuses = bonusStats.filter(({ disabled }) => !disabled).length
  const facts = [
    teammates.length
      ? t('setup.teammates', {
          names: getListFormat(i18n.resolvedLanguage).format(
            teammates.map((member) => t(`charNames_gen:${member}`))
          ),
        })
      : t('setup.noTeammates'),
    team.bangboo && t(`bangbooNames_gen:${team.bangboo.key}`),
    t('setup.def', { value: team.enemyDef }),
    t(isEnemyStunned(conditionals, key) ? 'setup.stunned' : 'setup.notStunned'),
    !!on && t('setup.conditionals', { count: on }),
    !!bonuses && t('setup.bonusStats', { count: bonuses }),
  ].filter(Boolean)
  return (
    <p className="mb-3 flex flex-wrap items-baseline gap-x-2 text-muted-foreground text-sm">
      <span>{facts.join(' · ')}</span>{' '}
      <Link
        to={optimizeAddress(key)}
        className="whitespace-nowrap rounded-sm text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:-mb-3 pointer-coarse:py-3"
      >
        {t('setup.change')}
      </Link>
    </p>
  )
}
