import { getUnitStr, groupedValue } from '@zenless-companion/common/util'
import {
  type DiscSubStatKey,
  statKeyTextMap,
} from '@zenless-companion/zzz/consts'
import {
  getTagLabel,
  OptTargetLabel,
  type ResolvedOptTarget,
  targetUnit,
} from '@zenless-companion/zzz/formula-ui'
import type { DiscUpgrade } from '@zenless-companion/zzz/solver'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import { joinLabels } from '@zenless-companion/zzz/ui/components'
import {
  BestFourth,
  DiscStatList,
  fourthChanceText,
  goalOdds,
  upgradeOdds,
} from '@zenless-companion/zzz/ui/disc'
import { useTranslation } from 'react-i18next'

function FourthChances({
  chances,
}: {
  chances: NonNullable<DiscUpgrade['fourthChances']>
}) {
  const { t } = useTranslation('disc')
  const groups = new Map<string, DiscSubStatKey[]>()
  for (const { key, chance } of [...chances].sort(
    (a, b) => b.chance - a.chance
  )) {
    const label = fourthChanceText(chance, chances)
    const stats = groups.get(label) ?? []
    stats.push(key)
    groups.set(label, stats)
  }
  if (groups.size === 1) return <p>{t('advice.fourthSame')}</p>
  return (
    <div>
      <p>{t('advice.fourthBreakdown')}</p>
      <ul>
        {Array.from(groups, ([label, stats]) => (
          <li className="flex gap-2" key={label}>
            <span className="w-12 shrink-0 text-right font-medium text-heading">
              {label}
            </span>
            <span>
              <DiscStatList stats={stats} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Outcome({
  target,
  upgrade,
  showChance,
  minimum,
}: {
  target: ResolvedOptTarget
  upgrade: DiscUpgrade
  showChance: boolean
  minimum?: number
}) {
  const { t } = useTranslation(['disc', 'discNames_gen', 'page_optimize'])
  const { equipped, current, swap, eligibleBest } = upgrade
  const odds = upgradeOdds(upgrade)
  const goal = goalOdds(upgrade)
  const format = (n: number) => groupedValue(n, targetUnit(target))
  return (
    <>
      <div>
        {t(
          minimum !== undefined
            ? 'goalWatch.target'
            : target.recommended
              ? 'advice.recommendedTarget'
              : 'advice.savedTarget'
        )}{' '}
        · <OptTargetLabel target={target} inline />
      </div>
      <p className="text-foreground">
        {t('advice.swap', {
          current: format(current),
          value: format(swap.value),
        })}
        {!equipped && <> · {t('advice.emptySlot')}</>}
      </p>
      {swap.lostSet && (
        <p>
          {t('advice.lostSet', {
            set: t(`discNames_gen:${swap.lostSet.key}`),
            bonus: t('setEffectNum', { setNum: swap.lostSet.count }),
          })}
        </p>
      )}
      {swap.blocked && <p>{t(`advice.${swap.blocked}`)}</p>}
      {!!swap.missedLimits?.length && (
        <p>
          {joinLabels(
            swap.missedLimits.map(({ tag, isMax, value }, i) => (
              <StatLabel key={i} statKey={tag.attribute ?? tag.q}>
                {t(
                  isMax
                    ? 'page_optimize:searchSettings.atMost'
                    : 'page_optimize:searchSettings.atLeast',
                  {
                    stat: [
                      tag.qt && t(`page_optimize:statLimits.${tag.qt}`),
                      statKeyTextMap[
                        getTagLabel({ q: tag.q, attribute: tag.attribute })
                      ] ?? tag.q,
                    ]
                      .filter(Boolean)
                      .join(' '),
                    value: `${value}${getUnitStr(tag.q)}`,
                  }
                )}
              </StatLabel>
            ))
          )}
        </p>
      )}
      {minimum !== undefined && (
        <p>
          {t('goalWatch.minimum', { value: format(minimum) })}
          {swap.meetsGoal && <> · {t('goalWatch.met')}</>}
        </p>
      )}
      {upgrade.kind !== 'exact' && (
        <>
          {eligibleBest !== undefined ? (
            <p>
              {t('advice.maximum', { best: format(eligibleBest) })}
              {showChance && odds && (
                <> · {t('advice.chance', { chance: odds.text })}</>
              )}
            </p>
          ) : (
            upgrade.blocked === 'limits' && <p>{t('advice.noEligible')}</p>
          )}
          {upgrade.blocked === 'level' && <p>{t('advice.maximumLevel')}</p>}
          {upgrade.fourthChances && (
            <FourthChances chances={upgrade.fourthChances} />
          )}
          {goal && <p>{t('goalWatch.chance', { chance: goal.text })}</p>}
          {goal?.bestFourth && <BestFourth goal stats={goal.bestFourth} />}
          {minimum !== undefined && !goal && upgrade.kind === 'unknown' && (
            <p>
              {t(
                upgrade.meetsGoal
                  ? 'goalWatch.unknown'
                  : 'goalWatch.unreachable'
              )}
            </p>
          )}
          {upgrade.kind === 'unknown' && (
            <p>
              {t(odds ? 'advice.scoreRange' : 'advice.unknown', {
                worst: format(upgrade.worst),
                best: format(upgrade.best),
              })}
            </p>
          )}
        </>
      )}
    </>
  )
}
