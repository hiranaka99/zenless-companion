import { CalcContext, TagContext } from '@zenless-companion/game-opt/formula-ui'
import { SheetStructureContext } from '@zenless-companion/game-opt/sheet-ui'
import type { WengineKey } from '@zenless-companion/zzz/consts'
import { own } from '@zenless-companion/zzz/formula'
import { type ReactNode, use } from 'react'

export function PhaseWrapper({
  wKey,
  children,
}: {
  wKey: WengineKey
  children: (phase: number) => ReactNode
}) {
  const calculator = use(SheetStructureContext) ?? use(CalcContext)
  const calc = calculator?.withTag(use(TagContext))
  if (!calc?.compute(own.common.count.sheet(wKey)).val) return children(1)
  return children(calc.compute(own.wengine.phase).val)
}
