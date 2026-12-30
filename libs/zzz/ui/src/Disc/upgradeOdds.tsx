import type { DiscSubStatKey } from '@zenless-companion/zzz/consts'
import type { DiscUpgrade, Upgrade } from '@zenless-companion/zzz/solver'
import { chanceText } from '@zenless-companion/zzz/util'
import { useTranslation } from 'react-i18next'
import { DiscStatList } from './DiscStat'

type FourthChances = NonNullable<DiscUpgrade['fourthChances']>

/** Keep close outcomes distinct in both the range and the breakdown. */
export function fourthChanceText(chance: number, outcomes: FourthChances) {
  const label = chanceText(chance)
  const ambiguous = outcomes.some(
    ({ chance: other }) =>
      Math.abs(other - chance) > 1e-12 && chanceText(other) === label
  )
  return ambiguous ? `${Number((chance * 100).toFixed(2))}%` : label
}

/** Show how much the upgrade odds depend on the missing fourth stat. */
export function upgradeOdds(
  upgrade?: Upgrade | DiscUpgrade,
  format = chanceText
) {
  if (!upgrade || ('blocked' in upgrade && upgrade.blocked)) return
  if (upgrade.kind === 'rolled')
    return {
      text: format(upgrade.chance),
      possible: upgrade.chance > 0,
      bestFourth: undefined,
    }
  return fourthOdds(upgrade.fourthChances)
}

export function goalOdds(upgrade: DiscUpgrade, format = chanceText) {
  if (upgrade.goalChance !== undefined)
    return { text: format(upgrade.goalChance), bestFourth: undefined }
  return fourthOdds(upgrade.fourthGoalChances)
}

function fourthOdds(outcomes?: FourthChances) {
  if (!outcomes?.length) return
  const chances = outcomes.map(({ chance }) => chance)
  const maximum = Math.max(...chances)
  const low = fourthChanceText(Math.min(...chances), outcomes)
  const high = fourthChanceText(maximum, outcomes)
  const best = outcomes.filter(({ chance }) => maximum - chance <= 1e-12)
  return {
    text: low === high ? low : `${low}–${high}`,
    bestFourth:
      best.length === outcomes.length ? undefined : best.map(({ key }) => key),
    possible: maximum > 0,
  }
}

export function UpgradeChance({
  odds,
}: {
  odds: NonNullable<ReturnType<typeof upgradeOdds>>
}) {
  const { t } = useTranslation('disc')
  return (
    <>
      <p className="font-medium text-heading">
        {t(odds.bestFourth ? 'advice.fourthRange' : 'advice.maxChance', {
          chance: odds.text,
        })}
      </p>
      {odds.bestFourth && <BestFourth stats={odds.bestFourth} />}
    </>
  )
}

export function BestFourth({
  stats,
  goal,
}: {
  stats: DiscSubStatKey[]
  goal?: boolean
}) {
  const { t } = useTranslation('disc')
  return (
    <p>
      {t(goal ? 'advice.bestGoalFourth' : 'advice.bestFourth', {
        count: stats.length,
      })}{' '}
      · <DiscStatList stats={stats} />
    </p>
  )
}
