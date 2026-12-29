import { TagContext } from '@zenless-companion/game-opt/formula-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  type FormulaRef,
  getMainCharacterKey,
  getTeamEnemy,
  getTeamTarget,
  initialCharacterData,
  isEnemyStunned,
  type OptimizationGoal,
  type Team,
} from '@zenless-companion/zzz/db'
import {
  CharacterContext,
  useCharacter,
  usePickedEnemy,
} from '@zenless-companion/zzz/db-ui'
import {
  agentTag,
  CharCalcProvider,
  OptTargetLabel,
  presetRows,
  resolveOptTarget,
  TargetHitLabel,
  targetValue,
  useZzzCalcContext,
} from '@zenless-companion/zzz/formula-ui'
import { getNumberFormat } from '@zenless-companion/zzz/i18n/formatters'
import { TargetPicker } from '@zenless-companion/zzz/page-optimize/target-picker'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { EquippedObservation } from './GoalHistory'

export type GoalSetup = Omit<OptimizationGoal, 'minimum'>

/** Read the saved squad and subscribe to today's gear without mounting Optimize's editors. */
export function GoalFight({
  setup: { agent, team, minimum },
  children,
  onSelect,
}: {
  setup: GoalSetup & { minimum?: number }
  children?: ReactNode
  onSelect?: (ref: FormulaRef) => void
}) {
  const owned = useCharacter(agent)
  const second = useCharacter(team.teammates[1]?.characterKey)
  const third = useCharacter(team.teammates[2]?.characterKey)
  const missing = team.teammates.find(
    (_, i) => ![owned, second, third][i]
  )?.characterKey
  const hit = team.frames[0]
  if (missing && !onSelect)
    return (
      <>
        <TargetHitLabel hit={hit} inline />
        <NeedsReview missing={missing} minimum={minimum} />
      </>
    )
  // Only for listing hits. A placeholder never supplies an equipped score.
  const character = owned ?? initialCharacterData(agent)
  return (
    <CharacterContext.Provider value={character}>
      <TagContext.Provider value={agentTag(agent)}>
        <CharCalcProvider
          character={character}
          team={team}
          wengineId={character.equippedWengine}
          discIds={character.equippedDiscs}
        >
          {onSelect ? (
            <>
              {missing && <NeedsReview missing={missing} />}
              <TargetPicker
                damageOnly
                readOnlySetup
                showValues={!missing}
                currentRef={hit.ref}
                listClassName="min-h-0 flex-1"
                onSelect={onSelect}
              />
            </>
          ) : (
            children
          )}
        </CharCalcProvider>
      </TagContext.Provider>
    </CharacterContext.Provider>
  )
}

export function GoalMinimum({ minimum }: { minimum: number }) {
  const { t, i18n } = useTranslation('page_plan')
  const format = getNumberFormat(
    i18n.language,
    minimum < 0.01
      ? { maximumSignificantDigits: 3 }
      : { maximumFractionDigits: 2 }
  )
  return (
    <span>{t('optimization.target', { value: format.format(minimum) })}</span>
  )
}

function NeedsReview({
  missing,
  minimum,
}: {
  missing?: CharacterKey
  minimum?: number
}) {
  const { t } = useTranslation(['page_plan', 'charNames_gen'])
  return (
    <p>
      {minimum !== undefined && (
        <>
          <GoalMinimum minimum={minimum} /> ·{' '}
        </>
      )}
      <strong className="text-heading">{t('optimization.review')}</strong>{' '}
      {missing
        ? t('optimization.missing', { agent: t(`charNames_gen:${missing}`) })
        : t('optimization.unavailable')}
    </p>
  )
}

export function GoalProgress({
  team,
  minimum,
  trackedGoal,
}: {
  team: Team
  minimum?: number
  trackedGoal?: OptimizationGoal
}) {
  const { t, i18n } = useTranslation('page_plan')
  const calc = useZzzCalcContext()!
  const owner = getMainCharacterKey(team)
  const { hits, settings } = getTeamTarget(team)
  if (!hits.length || hits.length !== team.frames.length)
    return <NeedsReview minimum={minimum} />
  const target = resolveOptTarget(
    owner,
    hits,
    isEnemyStunned(settings.conditionals, owner),
    presetRows(owner, calc)
  )
  const value = target.hits.every((hit) => hit.available)
    ? targetValue(calc, owner, target)
    : undefined
  const format = getNumberFormat(i18n.language, {
    maximumFractionDigits: 2,
  }).format
  const percent = getNumberFormat(i18n.language, {
    style: 'percent',
    maximumSignificantDigits: 3,
  }).format
  const gap =
    minimum !== undefined && value !== undefined ? minimum - value : undefined
  return (
    <>
      <div className="text-heading [overflow-wrap:anywhere] [&_span]:whitespace-normal!">
        <OptTargetLabel target={target} inline />
      </div>
      {value === undefined || !Number.isFinite(value) ? (
        <NeedsReview minimum={minimum} />
      ) : (
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 tabular-nums">
          {trackedGoal && (
            <EquippedObservation
              goal={trackedGoal}
              target={target}
              value={value}
            />
          )}
          <strong className="text-heading">
            {t('optimization.equipped', { value: format(value) })}
          </strong>
          {minimum !== undefined && gap !== undefined && (
            <>
              <GoalMinimum minimum={minimum} />
              <span>
                {percent(gap <= 0 ? 1 : Math.min(0.999, value / minimum))}
              </span>
              {gap <= 0 ? (
                <strong className="text-positive">
                  {t('optimization.reached')}
                </strong>
              ) : (
                <span>
                  {t(gap < 0.01 ? 'optimization.tiny' : 'optimization.gap', {
                    value: format(Math.max(0.01, gap)),
                  })}
                </span>
              )}
            </>
          )}
        </div>
      )}
    </>
  )
}

export function GoalAssumptions({
  setup: { team, filters },
}: {
  setup: GoalSetup
}) {
  const { t } = useTranslation([
    'page_plan',
    'page_optimize',
    'charNames_gen',
    'bangbooNames_gen',
  ])
  const { conditionals, critMode, bonusStats, enemyStats } =
    getTeamTarget(team).settings
  const enemy = usePickedEnemy(getTeamEnemy(team))
  const stunned = isEnemyStunned(conditionals, getMainCharacterKey(team))
  return (
    <div className="space-y-1 text-muted-foreground text-sm">
      <p>
        {team.teammates
          .map(({ characterKey }) => t(`charNames_gen:${characterKey}`))
          .join(' → ')}
        {team.bangboo && ` · ${t(`bangbooNames_gen:${team.bangboo.key}`)}`}
      </p>
      <p>
        {t(`page_optimize:hitModes.${critMode}`)} ·{' '}
        {t(
          stunned
            ? 'page_optimize:assumptions.stunned'
            : 'page_optimize:assumptions.notStunned'
        )}
      </p>
      <p>
        {enemy && `${enemy.choice.name} · `}
        {t('optimization.enemy', {
          def: team.enemyDef,
          stun: team.enemyStunMultiplier,
        })}
      </p>
      <p>
        {t('optimization.effects', {
          conditionals: conditionals.length,
          bonus: bonusStats.filter((s) => !s.disabled).length,
          enemy: enemyStats.length,
        })}
      </p>
      <p>
        {t('optimization.rules', {
          low: filters.levelLow,
          high: filters.levelHigh,
          limits: filters.statFilters.filter((s) => !s.disabled).length,
        })}{' '}
        · {t(filters.useEquipped ? 'optimization.borrow' : 'optimization.own')}
      </p>
      <p>
        {filters.optWengine
          ? t('optimization.engine', {
              low: filters.wlevelLow,
              high: filters.wlevelHigh,
            })
          : t('optimization.currentEngine')}
      </p>
    </div>
  )
}
