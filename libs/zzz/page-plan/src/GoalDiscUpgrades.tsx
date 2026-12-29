import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import type { Unit } from '@zenless-companion/common/util'
import {
  getMainCharacterKey,
  getTeamTarget,
  type ICachedDisc,
  isEnemyStunned,
  type OptimizationGoal,
  teamCharacterKeys,
} from '@zenless-companion/zzz/db'
import {
  useCharacter,
  useDatabaseContext,
  useDiscs,
  useProtectedAgents,
  useWengine,
} from '@zenless-companion/zzz/db-ui'
import {
  presetRows,
  resolveOptTarget,
  targetFrames,
  targetUnit,
  targetValue,
  useZzzCalcContext,
} from '@zenless-companion/zzz/formula-ui'
import {
  TargetMetric,
  UpgradeResults,
  UpgradeRow,
  useUpgradeWork,
} from '@zenless-companion/zzz/formula-ui/upgrades'
import { getNumberFormat } from '@zenless-companion/zzz/i18n/formatters'
import {
  compareUpgrades,
  findGoalUpgrades,
  type GoalUpgrade,
  getUpgradeDiscs,
  isBetter,
  isMaxLevel,
  type UpgradeSetup,
} from '@zenless-companion/zzz/solver'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

type Work = {
  setup: UpgradeSetup
  discs: ICachedDisc[]
  goal: OptimizationGoal
}
const check = ({ setup, discs, goal }: Work, signal: AbortSignal) =>
  findGoalUpgrades(setup, discs, goal, signal)

export function GoalDiscUpgrades({ goal }: { goal: OptimizationGoal }) {
  const { t } = useTranslation(['page_plan', 'upgrades'])
  const { agent, filters, team } = goal
  const { database } = useDatabaseContext()
  const inventory = useDataManagerValues(database.discs)
  const protectedAgents = useProtectedAgents()
  const character = useCharacter(agent)
  const equipped = useDiscs(character?.equippedDiscs)
  const wengine = useWengine(character?.equippedWengine)
  const calc = useZzzCalcContext()!
  const resolved = useMemo(() => {
    const owner = getMainCharacterKey(team)
    const { hits, settings } = getTeamTarget(team)
    if (!hits.length || hits.length !== team.frames.length) return
    const target = resolveOptTarget(
      owner,
      hits,
      isEnemyStunned(settings.conditionals, owner),
      presetRows(owner, calc)
    )
    if (
      !target.hits.every((hit) => hit.available) ||
      !Number.isFinite(targetValue(calc, owner, target))
    )
      return
    const frames = targetFrames(target, undefined, agent)
    if (frames?.length === hits.length) return { target, frames }
    return undefined
  }, [team, calc, agent])
  const discs = useMemo(
    () =>
      getUpgradeDiscs(
        agent,
        [...teamCharacterKeys(team), ...protectedAgents],
        filters,
        inventory
      ).filter((disc) => !isMaxLevel(disc)),
    [agent, team, protectedAgents, filters, inventory]
  )
  const inputs = useMemo<Work[]>(
    () =>
      resolved && character
        ? [
            {
              setup: {
                characterKey: agent,
                equipped,
                wengine,
                calc,
                target: resolved.frames,
              },
              discs,
              goal,
            },
          ]
        : [],
    [resolved, character, agent, equipped, wengine, calc, discs, goal]
  )
  const result = useUpgradeWork(inputs, check).get(inputs[0])
  const found = useMemo(
    () =>
      [...(result?.found ?? [])].sort(
        (a, b) =>
          Number(b.meetsGoal) - Number(a.meetsGoal) ||
          Number(!!a.blocked) - Number(!!b.blocked) ||
          compareUpgrades(a, b)
      ),
    [result]
  )
  if (!resolved || !character)
    return <p role="status">{t('goalDiscs.unavailable')}</p>
  if (!discs.length) return <p role="status">{t('goalDiscs.empty')}</p>
  const unit = targetUnit(resolved.target)
  const done = result?.state === 'done'
  const failed = result?.state === 'failed'
  return (
    <div className="space-y-2 text-sm">
      <p>{t('goalDiscs.basis')}</p>
      <p className="text-muted-foreground">
        {t('goalDiscs.scope')} {t('goalDiscs.odds')}
      </p>
      <UpgradeResults
        label={t('goalDiscs.list')}
        items={found}
        status={
          failed
            ? t('upgrades:failed')
            : done
              ? t('upgrades:checked', { count: found.length })
              : t('upgrades:checking')
        }
        progress={done || failed ? undefined : found.length / discs.length}
      >
        {(upgrade) => (
          <UpgradeRow
            key={upgrade.disc.id}
            upgrade={upgrade}
            unit={unit}
            details={<Copies upgrade={upgrade} />}
            target={<TargetMetric target={resolved.target} />}
            numbers={<Outcomes upgrade={upgrade} unit={unit} />}
          />
        )}
      </UpgradeResults>
    </div>
  )
}

function Copies({ upgrade: { disc, equipped } }: { upgrade: GoalUpgrade }) {
  const { t } = useTranslation(['page_plan', 'discNames_gen'])
  return (
    <>
      <p>
        {t(disc.location ? 'goalDiscs.copy' : 'goalDiscs.free', {
          id: disc.id,
        })}
      </p>
      {equipped && equipped.id !== disc.id && (
        <p>
          {t('goalDiscs.replaces', {
            id: equipped.id,
            set: t(`discNames_gen:${equipped.setKey}`),
            level: equipped.level,
          })}
        </p>
      )}
    </>
  )
}

function Outcomes({ upgrade, unit }: { upgrade: GoalUpgrade; unit: Unit }) {
  const { t, i18n } = useTranslation('page_plan')
  const { blocked, meetsGoal, eligibleBest, current } = upgrade
  const format = getNumberFormat(i18n.language, {
    maximumFractionDigits: 2,
    style: unit === '%' ? 'percent' : 'decimal',
  })
  const value = (n: number) => format.format(n) + (unit === '%' ? '' : unit)
  const percent = getNumberFormat(i18n.language, {
    style: 'percent',
    maximumSignificantDigits: 3,
  }).format
  const odds = (n: number) =>
    n > 0.999 && n < 1 ? `>${percent(0.999)}` : percent(n)
  const best = upgrade.kind === 'exact' ? upgrade.value : upgrade.best
  const worst = upgrade.kind === 'exact' ? upgrade.value : upgrade.worst
  return (
    <div className="space-y-1 tabular-nums">
      <strong className={meetsGoal ? 'text-positive' : 'text-heading'}>
        {blocked
          ? t(`goalDiscs.${blocked}`)
          : t(meetsGoal ? 'goalDiscs.possible' : 'goalDiscs.short')}
      </strong>
      <p>
        {best === worst
          ? t('goalDiscs.exact', { value: value(best) })
          : t('goalDiscs.range', { worst: value(worst), best: value(best) })}
      </p>
      {upgrade.kind === 'rolled' && (
        <>
          {best !== worst && (
            <p>{t('goalDiscs.average', { value: value(upgrade.average) })}</p>
          )}
          {!blocked && (
            <div className="flex flex-wrap gap-x-3 font-medium">
              <span>
                {t('goalDiscs.goal', { chance: odds(upgrade.goalChance) })}
              </span>
              <span>
                {t('goalDiscs.improve', { chance: odds(upgrade.chance) })}
              </span>
            </div>
          )}
        </>
      )}
      {eligibleBest !== undefined && eligibleBest < best && (
        <p>{t('goalDiscs.eligible', { value: value(eligibleBest) })}</p>
      )}
      {eligibleBest !== undefined && upgrade.kind !== 'rolled' && (
        <p>
          {t(
            isBetter(eligibleBest, current)
              ? 'goalDiscs.better'
              : 'goalDiscs.noGain'
          )}
        </p>
      )}
    </div>
  )
}
