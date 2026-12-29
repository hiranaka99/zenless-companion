import { groupedValue } from '@zenless-companion/common/util'
import {
  OptTargetLabel,
  type ResolvedOptTarget,
  targetUnit,
} from '@zenless-companion/zzz/formula-ui'
import { chanceText } from '@zenless-companion/zzz/formula-ui/upgrades'
import type { DiscUpgrade } from '@zenless-companion/zzz/solver'
import { useTranslation } from 'react-i18next'

export function Outcome({
  target,
  upgrade,
}: {
  target: ResolvedOptTarget
  upgrade: DiscUpgrade
}) {
  const { t } = useTranslation(['disc', 'discNames_gen'])
  const { equipped, current, swap, eligibleBest } = upgrade
  const format = (n: number) => groupedValue(n, targetUnit(target))
  return (
    <>
      <div>
        {t(
          target.recommended ? 'advice.recommendedTarget' : 'advice.savedTarget'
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
      {upgrade.kind !== 'exact' && (
        <>
          {eligibleBest !== undefined ? (
            <p>
              {t('advice.maximum', { best: format(eligibleBest) })}
              {upgrade.kind === 'rolled' && (
                <>
                  {' '}
                  · {t('advice.chance', { chance: chanceText(upgrade.chance) })}
                </>
              )}
            </p>
          ) : (
            upgrade.blocked === 'limits' && <p>{t('advice.noEligible')}</p>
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
