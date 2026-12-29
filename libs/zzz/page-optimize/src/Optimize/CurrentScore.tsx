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

/** What the value of the current target is: its metric, or the stat itself. */
export function CurrentMetric() {
  const { t } = useTranslation('page_optimize')
  const target = useResolvedOptTarget()
  const agent = useTargetAgent()
  const agentMetric = useAgentMetric()
  const { ref, several } = target
  if (several || ref?.sheet !== 'stat')
    return agentMetric(t([targetMetricKey(target), 'unknownMetric']), agent)
  return (
    <SetupOwnerTag>
      {agentMetric('', agent)}
      <OptTargetSelectedLabel formulaRef={ref} inline />
    </SetupOwnerTag>
  )
}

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
  const unit = targetUnit(target)
  return (
    <>
      {show !== 'change' && (
        <div>
          {show === 'now' && `${t('scoreNow')} `}
          <CurrentMetric /> <strong>{groupedValue(value, unit)}</strong>
        </div>
      )}
      {show !== 'change' && agent && <EquippedSecondStat />}
      {base !== undefined && Number.isFinite(base) && (
        <Comparison
          value={value}
          base={base}
          label={name ? t('vsBuild', { name }) : t('results.vsEquipped')}
        />
      )}
    </>
  )
}
