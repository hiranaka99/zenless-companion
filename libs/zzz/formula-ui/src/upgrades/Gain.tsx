import {
  groupedValue,
  type Unit,
  valueString,
} from '@zenless-companion/common/util'
import { isBetter, relativeGain } from '@zenless-companion/zzz/solver'
import type { ReactNode } from 'react'

/** How much more or less the target is worth than now */
export function Gain({
  value,
  current,
  unit,
  none = '0%',
}: {
  value: number
  current: number
  /** Of the target's value */
  unit: Unit
  /** Instead of a number, if both are the same apart from rounding errors */
  none?: ReactNode
}) {
  const better = isBetter(value, current)
  const worse = isBetter(current, value)
  return (
    <span
      className={
        better ? 'text-positive' : worse ? 'text-destructive' : undefined
      }
    >
      {better || worse ? gainText(value, current, unit) : none}
    </span>
  )
}

/**
 * As a part of the current value. Nothing is a part of 0, so from there it is
 * both values, which can't be mistaken for one.
 */
function gainText(value: number, current: number, unit: Unit) {
  if (!current) return `${groupedValue(0, unit)} → ${groupedValue(value, unit)}`
  const gain = relativeGain(value, current)
  const text = valueString(gain, '%', 1)
  // A small change isn't none.
  if (!Number.parseFloat(text)) return gain > 0 ? '<0.1%' : '>-0.1%'
  return gain > 0 ? `+${text}` : text
}
