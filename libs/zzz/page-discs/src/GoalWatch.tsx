import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { allSkillKeys } from '@zenless-companion/zzz/consts'
import {
  getMainCharacterKey,
  type OptimizationGoal,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { useDiscWatches } from '@zenless-companion/zzz/ui/disc-advice'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

export function GoalWatch({
  goal: { agent, team },
}: {
  goal: OptimizationGoal
}) {
  const { t } = useTranslation([
    'disc',
    'charNames_gen',
    'page_characters',
    'wengineNames_gen',
  ])
  const { database } = useDatabaseContext()
  const { missing } = useDiscWatches()
  const absent = missing.get(agent)
  const owner = getMainCharacterKey(team)
  const names = {
    agent: t(`charNames_gen:${agent}`),
    owner: t(`charNames_gen:${owner}`),
  }
  const plan = useDataEntryBase(database.plans, ({ plans }) =>
    plans.find((p) => p.agent === agent)
  )
  const now = database.chars.get(agent)
  const changes: string[] = []
  if (now && plan) {
    for (const key of [
      'level',
      'promotion',
      'core',
      ...allSkillKeys,
    ] as const) {
      if (plan[key] <= now[key]) continue
      const label =
        key === 'promotion'
          ? t('goalWatch.promotion')
          : t(`page_characters:table.${key}`)
      changes.push(`${label} ${now[key]} → ${plan[key]}`)
    }
    const engine = database.wengines.get(now.equippedWengine)
    const next = plan.wengine
    if (
      next &&
      (engine?.key !== next.key ||
        engine.level < next.level ||
        engine.modification < next.modification)
    )
      changes.push(
        t('goalWatch.engine', {
          name: t(`wengineNames_gen:${next.key}`),
          level: next.level,
        })
      )
  }
  return (
    <div className="text-sm text-muted-foreground">
      <Link
        to={`/plan?goal=${agent}`}
        className="inline-flex items-center text-primary underline max-md:min-h-11 pointer-coarse:min-h-11"
      >
        {t('goalWatch.roles', names)}
      </Link>
      {absent ? (
        <p>{t('goalWatch.missing', { name: t(`charNames_gen:${absent}`) })}</p>
      ) : (
        <>
          {owner !== agent && <p>{t('goalWatch.teammate', names)}</p>}
          <p>
            {t('goalWatch.current')}{' '}
            {changes.length > 0 &&
              t('goalWatch.planned', { changes: changes.join(' · ') })}
          </p>
        </>
      )}
    </div>
  )
}
