import type { Read } from '@zenless-companion/game-opt/engine'
import { own, type Tag } from '@zenless-companion/zzz/formula'
import type { ResolvedOptTarget } from './agentCalculator'

/** Only linear grants have a single initial stat threshold. Keep the exact
 * score for comparisons and round the required stat up for whole-stat builds. */
export function supportLimits(
  target: ResolvedOptTarget,
  value: number | undefined,
  read: (node: Read<Tag>) => number | undefined
) {
  if (
    value === undefined ||
    target.several ||
    target.ref?.name !== 'supportGrant'
  )
    return
  const get = (node: Read<Tag>) => read(node.withTag({ preset: target.preset }))
  const maximum = get(own.formula.supportCap)
  if (!maximum) return
  const atk = get(own.formula.supportAtkScale)
  const stat = atk ? 'atk' : 'hp'
  const scale = atk || get(own.formula.supportHpScale)
  const initial = get(own.initial[stat])
  if (!scale || initial === undefined) return
  const threshold = (maximum - (get(own.formula.supportFlat) ?? 0)) / scale
  const ceil = (x: number) => Math.ceil(x - 1e-8)
  return {
    maximum,
    initialStat: stat,
    initialValue: initial,
    required: ceil(threshold),
    missing: Math.max(0, ceil(threshold - initial)),
    capped: value >= maximum - 1e-8,
  }
}
