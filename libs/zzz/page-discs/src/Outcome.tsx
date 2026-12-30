import { getUnitStr, groupedValue } from '@zenless-companion/common/util'
import { statKeyTextMap } from '@zenless-companion/zzz/consts'
import {
  getTagLabel,
  OptTargetLabel,
  type ResolvedOptTarget,
  targetUnit,
} from '@zenless-companion/zzz/formula-ui'
import { chanceText } from '@zenless-companion/zzz/formula-ui/upgrades'
import type { DiscUpgrade } from '@zenless-companion/zzz/solver'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import { joinLabels } from '@zenless-companion/zzz/ui/components'
import { useTranslation } from 'react-i18next'

export function Chance({ chance }: { chance: number }) {
  const { t } = useTranslation('disc')
  return t('advice.chance', { chance: chanceText(chance) })
}

export function Outcome({
  target,
  upgrade,
  minimum,
}: {
  target: ResolvedOptTarget
  upgrade: DiscUpgrade
  minimum?: number
}) {
  const { t } = useTranslation(['disc', 'discNames_gen', 'page_optimize'])
  const { equipped, current, swap, eligibleBest } = upgrade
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
              {upgrade.kind === 'rolled' && (
                <>
                  {' '}
                  · <Chance chance={upgrade.chance} />
                </>
              )}
            </p>
          ) : (
            upgrade.blocked === 'limits' && <p>{t('advice.noEligible')}</p>
          )}
          {upgrade.blocked === 'level' && <p>{t('advice.maximumLevel')}</p>}
          {upgrade.goalChance !== undefined && (
            <p>
              {t('goalWatch.chance', {
                chance: chanceText(upgrade.goalChance),
              })}
            </p>
          )}
          {minimum !== undefined && upgrade.kind === 'unknown' && (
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
              {t('advice.unknown', {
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
