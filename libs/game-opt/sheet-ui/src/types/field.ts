import type { Unit } from '@zenless-companion/common/util'
import type {
  Calculator,
  IConditionalData,
} from '@zenless-companion/game-opt/engine'
import type { Tag } from '@zenless-companion/pando/engine'
import type { ReactNode } from 'react'

export type TagField = {
  title: ReactNode
  fieldRef: Tag
  subtitle?: ReactNode // appears after title
  /** Overrides unit inferred from `fieldRef.q` (`%` from keys ending `_`). */
  unit?: Unit
  /** Decimal places for fractional values, overriding the unit default. */
  toFixed?: number
  /** Show a valid zero even when other conditions can make the field unavailable. */
  showZero?: boolean | ((calc: Calculator) => boolean)
}

export type MultiTagField = {
  title: ReactNode
  fieldRefs: Array<{ label?: ReactNode; ref: Tag }>
}

export type TextField = {
  title: ReactNode
  fieldValue: ReactNode
  unit?: ReactNode
  /** Set if `fieldValue` is a control for a conditional */
  metadata?: IConditionalData
}

export type Field = TagField | TextField | MultiTagField

export function isTagField(field: Field): field is TagField {
  return 'fieldRef' in field
}

export function isMultiTagField(field: Field): field is MultiTagField {
  return 'fieldRefs' in field
}
