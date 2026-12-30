import { groupedValue } from '@zenless-companion/common/util'
import { useCharacterContext } from '@zenless-companion/zzz/db-ui'
import {
  OptTargetLabel,
  SetupOwnerTag,
  shareTexts,
  supportLimits,
  targetMetricKey,
  targetUnit,
  useEquippedHitTotals,
  useEquippedOptTargetValue,
  useEquippedValue,
  useResolvedOptTarget,
} from '@zenless-companion/zzz/formula-ui'
import { cn } from 'cn'
import { useContext, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { changeText } from './Optimize/BuildSummary'
import { EquippedSecondStat } from './Optimize/SecondStat'
import { useTargetName } from './OptTargetRow/useTargetHits'
import {
  TargetChoiceContext,
  useTargetAgent,
  useTargetId,
} from './targetChoice'

/** The target's value with equipped gear, to see what each edit does to it. */
export function TargetTile() {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const resolved = useResolvedOptTarget()
  const value = useEquippedOptTargetValue()
  const limits = supportLimits(resolved, value, useEquippedValue())
  const hitTotals = useEquippedHitTotals()
  const name = useTargetName()
  const geared = t(`charNames_gen:${useCharacterContext()!.key}`)
  const agent = useTargetAgent()
  const chosen = useContext(TargetChoiceContext).agent
  const titleId = useId()
  const target = useTargetId()
  const [seen, setSeen] = useState<{
    target?: string
    value?: number
    /** The value before the last edit that changed it. */
    before?: number
  }>({ target, value })
  // While a sheet loads or no hit is available, keep the last value to compare.
  if (
    target !== seen.target ||
    (value !== undefined && !Object.is(value, seen.value))
  )
    setSeen({
      target,
      value,
      before: target === seen.target ? seen.value : undefined,
    })
  if (value === undefined) return null
  const { before } = seen
  const change = before === undefined ? undefined : changeText(value, before)
  return (
    // biome-ignore lint/a11y/useSemanticElements: It groups a value, not fields
    <div role="group" aria-labelledby={titleId} className="py-3">
      <p id={titleId} className="text-muted-foreground text-sm">
        {agent
          ? t('agentTargetNow', {
              agent: t(`charNames_gen:${agent}`),
              geared,
            })
          : // Next to the own setup, while the search uses another one.
            t(chosen ? 'ownTargetNow' : 'targetNow', { agent: geared })}
      </p>
      <div
        className={cn(
          'text-sm [overflow-wrap:anywhere]',
          // The row above has the name of the target, or of its single hit.
          !agent && !chosen && !resolved.several && 'sr-only'
        )}
      >
        {(agent || chosen) && name && <strong>{name}</strong>}
        <SetupOwnerTag>
          <OptTargetLabel
            target={resolved}
            shares={hitTotals && shareTexts(hitTotals)}
          />
        </SetupOwnerTag>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
        <strong
          data-slot="target-value"
          className="font-display font-normal text-4xl text-heading leading-tight"
        >
          {groupedValue(value, targetUnit(resolved))}
        </strong>
        <span>{t([targetMetricKey(resolved), 'unknownMetric'])}</span>
        {change && (
          <span
            className={cn(
              'text-sm',
              value > before! ? 'text-positive' : 'text-destructive'
            )}
          >
            <strong>{change}</strong> {t('sinceLastEdit')}
          </span>
        )}
      </div>
      {resolved.list.some((hit) => hit.ref.name === 'catsGaze') && (
        <GazeAssumptions />
      )}
      {limits && (
        <p className="text-muted-foreground text-sm">
          {t(limits.capped ? 'supportCapped' : 'supportRemaining', {
            maximum: limits.maximum,
            required: limits.required,
            stat: limits.initialStat.toUpperCase(),
            missing: limits.missing,
          })}
        </p>
      )}
      {agent && <EquippedSecondStat />}
    </div>
  )
}

function GazeAssumptions() {
  const { t } = useTranslation(['page_optimize', 'char_Sunna'])
  return (
    <p className="text-muted-foreground text-sm">
      {t('gazeCountAssumed')} {t('char_Sunna:gazeAssumptions')}
    </p>
  )
}
