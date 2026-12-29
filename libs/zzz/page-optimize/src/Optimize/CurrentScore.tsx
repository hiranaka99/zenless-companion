import { groupedValue } from '@zenless-companion/common/util'
import {
  OptTargetSelectedLabel,
  SetupOwnerTag,
  targetMetricKey,
  targetUnit,
  useEquippedOptTargetValue,
  useResolvedOptTarget,
} from '@zenless-companion/zzz/formula-ui'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { useAgentMetric, useTargetAgent } from '../targetChoice'
import { EquippedContext } from './BuildRow'
import { Comparison, type PinnedBuild } from './BuildSummary'
import { EquippedSecondStat } from './SecondStat'

/** The row’s calculator scores it for the current target. */
export function CurrentScore({
  show = 'value',
  pinned,
  equippedValue,
}: {
  show?: 'value' | 'now' | 'change'
  pinned?: PinnedBuild
  equippedValue?: number
}) {
  const {
    target: { available: equippedAvailable },
  } = useContext(EquippedContext)!
  const base = pinned ? pinned.currentValue : equippedValue
  const name = pinned?.name
  const { t } = useTranslation('page_optimize')
  const target = useResolvedOptTarget()
  const agent = useTargetAgent()
  const agentMetric = useAgentMetric()
  const value = useEquippedOptTargetValue()
  if (value === undefined || !Number.isFinite(value)) {
    if (
      !target.available &&
      target.hits.some(({ ref }) => ref) &&
      (equippedAvailable || (base !== undefined && Number.isFinite(base)))
    )
      return (
        <p className="text-muted-foreground">
          {show === 'now' && `${t('scoreNow')} `}
          {t('buildTargetUnavailable')}
        </p>
      )
    return null
  }
  const { ref, several } = target
  const unit = targetUnit(target)
  const score = base !== undefined && groupedValue(base, unit)
  return (
    <>
      {show !== 'change' && (
        <div>
          {show === 'now' && `${t('scoreNow')} `}
          {!several && ref?.sheet === 'stat' ? (
            <SetupOwnerTag>
              {agentMetric('', agent)}
              <OptTargetSelectedLabel formulaRef={ref} inline />
            </SetupOwnerTag>
          ) : (
            agentMetric(t([targetMetricKey(target), 'unknownMetric']), agent)
          )}{' '}
          <strong>{groupedValue(value, unit)}</strong>
        </div>
      )}
      {show !== 'change' && agent && <EquippedSecondStat />}
      {base !== undefined && Number.isFinite(base) && (
        <Comparison
          value={value}
          base={base}
          label={
            name
              ? t('vsBuildScore', { name, score })
              : t('vsEquipped', { score })
          }
        />
      )}
    </>
  )
}
