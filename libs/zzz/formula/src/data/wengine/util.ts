import { registerEquipment } from '@zenless-companion/game-opt/formula'
import type { NumNode } from '@zenless-companion/pando/engine'
import { cmpEq, cmpGE } from '@zenless-companion/pando/engine'
import type { WengineKey } from '@zenless-companion/zzz/consts'
import { getWengineStat } from '@zenless-companion/zzz/stats/wengine'
import type {
  DamageType,
  Read,
  Tag,
  TagMapNodeEntries,
  TagMapNodeEntry,
} from '../util'
import { own, ownBuff, registerBuff, registerDmgTypeBuff } from '../util'

/** Registers the W-Engine's base stats, second stat and `data`. */
export function registerWengine(
  key: WengineKey,
  ...data: (TagMapNodeEntry | TagMapNodeEntries)[]
): TagMapNodeEntries {
  return registerEquipment<Tag>(key, 'wengine', entriesForWengine(key), ...data)
}

function entriesForWengine(key: WengineKey): TagMapNodeEntries {
  const { base_statkey, second_statkey } = getWengineStat(key)
  const count = own.common.count.sheet(key)
  return [
    ownBuff.base[base_statkey].add(
      cmpGE(count, 1, own.wengine.wengineBase.sheet(key))
    ),
    ownBuff.initial[second_statkey].add(
      cmpGE(count, 1, own.wengine.wengineSecond.sheet(key))
    ),
  ]
}

/**
 * The checks that a W-Engine's passive needs: it is equipped, by an Agent of its
 * specialty.
 * @returns `gate` makes a value 0 without them, `shown` hides a listing without
 * them. Both `buff` and `dmgTypeBuff` use `shown`. Wrap the value in `gate`.
 */
export function wengineBuffs(key: WengineKey) {
  const count = own.common.count.sheet(key)
  const { type } = getWengineStat(key)
  const shown = cmpGE(
    count,
    1,
    cmpEq(type, own.char.specialty, 'infer', ''),
    ''
  )
  return {
    gate: (value: NumNode) =>
      cmpGE(count, 1, cmpEq(type, own.char.specialty, value)),
    shown,
    buff: (
      name: string,
      entries: TagMapNodeEntry | TagMapNodeEntries,
      team?: boolean
    ) => registerBuff(name, entries, shown, team),
    dmgTypeBuff: (
      name: string,
      stat: Read,
      types: readonly DamageType[],
      value: NumNode,
      listedStat?: Read
    ) =>
      registerDmgTypeBuff(name, stat, types, value, {
        cond: shown,
        listedStat,
      }),
  }
}
