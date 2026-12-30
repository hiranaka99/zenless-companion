import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import { groupedValue } from '@zenless-companion/common/util'
import type { DiscReview, ICachedDisc } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import {
  type ResolvedOptTarget,
  targetUnit,
} from '@zenless-companion/zzz/formula-ui'
import {
  type DiscUpgrade,
  findDiscAlternative,
} from '@zenless-companion/zzz/solver'
import { joinLabels } from '@zenless-companion/zzz/ui/components'
import {
  BestFourth,
  DiscStat,
  discSubstats,
  goalOdds,
  upgradeOdds,
} from '@zenless-companion/zzz/ui/disc'
import type { AgentComparisons } from '@zenless-companion/zzz/ui/disc-advice'
import { gearCopyNumber } from '@zenless-companion/zzz/util'
import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

export function Leveling({
  row,
  work,
  note,
}: {
  row: DiscReview
  work: AgentComparisons
  note?: 'unknownSetup' | 'changed'
}) {
  const { t } = useTranslation('disc')
  const { compare, target } = work
  const upgrade = work.results.get(row.id)?.upgrade
  const { preceding } = row
  const [history, setHistory] = useState<{
    current: DiscUpgrade
    result: DiscUpgrade | null
  }>()
  const previous =
    history && history.current === upgrade ? history.result : undefined
  useEffect(() => {
    if (!compare || !upgrade || !preceding) return
    const controller = new AbortController()
    const { signal } = controller
    const observations = compare([{ ...upgrade.disc, ...preceding }], signal)
    const current = upgrade
    async function run() {
      try {
        for await (const [result] of observations)
          if (!signal.aborted)
            setHistory({ current, result: result.upgrade ?? null })
      } catch {
        if (!signal.aborted) setHistory({ current, result: null })
      }
    }
    void run()
    return () => controller.abort()
  }, [compare, upgrade, preceding])
  if (!target || !upgrade) return <p>{t('leveling.unavailable')}</p>
  return (
    <div className="space-y-1">
      {note && <p>{t(`leveling.${note}`)}</p>}
      {!preceding || previous === null ? (
        <p>{t('leveling.missing')}</p>
      ) : previous ? (
        <Estimate
          label={t('leveling.previous', { level: previous.disc.level })}
          upgrade={previous}
          target={target}
        />
      ) : (
        <p>{t('advice.working')}</p>
      )}
      <Estimate
        label={t('leveling.now', { level: upgrade.disc.level })}
        upgrade={upgrade}
        target={target}
      />
      <Alternative work={work} disc={upgrade.disc} target={target} />
    </div>
  )
}

function Estimate({
  label,
  upgrade,
  target,
}: {
  label: ReactNode
  upgrade: DiscUpgrade
  target: ResolvedOptTarget
}) {
  const { t } = useTranslation('disc')
  const format = (n: number) => groupedValue(n, targetUnit(target))
  const details = [label]
  const odds = upgradeOdds(upgrade)
  const goal = goalOdds(upgrade)
  const blocked =
    upgrade.blocked &&
    t(
      upgrade.blocked === 'limits'
        ? 'advice.noEligible'
        : upgrade.blocked === 'level'
          ? 'advice.maximumLevel'
          : `advice.${upgrade.blocked}`
    )
  if (upgrade.kind === 'exact') {
    details.push(t('leveling.actual', { value: format(upgrade.value) }))
    if (upgrade.meetsGoal) details.push(t('goalWatch.met'))
    else if (blocked) details.push(blocked)
  } else {
    if (upgrade.eligibleBest !== undefined)
      details.push(t('leveling.best', { value: format(upgrade.eligibleBest) }))
    else if (blocked) details.push(blocked)
    if (odds) details.push(t('leveling.odds', { chance: odds.text }))
    if (goal) details.push(t('goalWatch.chance', { chance: goal.text }))
    if (upgrade.kind === 'unknown') {
      details.push(
        t(odds ? 'advice.scoreRange' : 'advice.unknown', {
          worst: format(upgrade.worst),
          best: format(upgrade.best),
        })
      )
      if (!goal && upgrade.meetsGoal !== undefined)
        details.push(
          t(upgrade.meetsGoal ? 'goalWatch.unknown' : 'goalWatch.unreachable')
        )
    }
  }
  return (
    <div>
      <p>{joinLabels(details)}</p>
      {odds?.bestFourth && <BestFourth stats={odds.bestFourth} />}
      {goal?.bestFourth && <BestFourth goal stats={goal.bestFourth} />}
    </div>
  )
}

function Alternative({
  work,
  disc,
  target,
}: {
  work: AgentComparisons
  disc: ICachedDisc
  target: ResolvedOptTarget
}) {
  const { t } = useTranslation(['disc', 'discNames_gen', 'charNames_gen'])
  const { database } = useDatabaseContext()
  const inventory = useDataManagerValues(database.discs)
  const [found, setFound] = useState<{
    work: AgentComparisons
    inventory: typeof inventory
    result: Awaited<ReturnType<typeof findDiscAlternative>>
  }>()
  useEffect(() => {
    if (!work.compare || work.status === 'working') return
    const controller = new AbortController()
    const { signal } = controller
    void findDiscAlternative(
      disc,
      inventory,
      work.setup,
      work.compare,
      work.results,
      signal
    )
      .then((result) => {
        if (!signal.aborted) setFound({ work, inventory, result })
      })
      .catch(() => {
        if (!signal.aborted) setFound({ work, inventory, result: 'partial' })
      })
    return () => controller.abort()
  }, [disc, inventory, work])

  const result =
    found?.work === work && found.inventory === inventory
      ? found.result
      : undefined
  if (!result) return <p role="status">{t('leveling.checking')}</p>
  if (typeof result === 'string') return <p>{t(`leveling.${result}`)}</p>
  const { id, setKey, slotKey, rarity, level, location, mainStatKey } =
    result.disc
  const label = joinLabels([
    t('leveling.alternative'),
    t(`discNames_gen:${setKey}`),
    t('slotName', { slotKey }),
    t('review.stats', { rank: rarity, level }),
    t('duplicateCopy', { number: gearCopyNumber(id) }),
    <DiscStat key="main" statKey={mainStatKey} />,
    ...discSubstats(result.disc).map(({ key, value }) => (
      <span key={key}>
        <DiscStat statKey={key} /> {value}
      </span>
    )),
    location &&
      t('editor.equippedBy', { owner: t(`charNames_gen:${location}`) }),
  ])
  return <Estimate label={label} upgrade={result} target={target} />
}
