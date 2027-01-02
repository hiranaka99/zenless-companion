import type { CalcMeta, Tag } from '@zenless-companion/game-opt/engine'
import type { CalcResult } from '@zenless-companion/pando/engine'
import { createContext } from 'react'
import type { FormulaText } from '../types'

/** Formula texts already built for the current calculator */
export const FormulaTextCacheContext = createContext<
  Map<CalcResult<number, CalcMeta<Tag, never>>, FormulaText>
>(new Map())
