import { registerEquipment } from '@zenless-companion/game-opt/formula'
import {
  cmpGE,
  cmpNE,
  type NumNode,
  tagVal,
} from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { disc2pEffect } from '@zenless-companion/zzz/consts'
import type {
  DamageType,
  Read,
  Tag,
  TagMapNodeEntries,
  TagMapNodeEntry,
} from '../util'
import { getStatFromStatKey, own, ownBuff, registerBuff } from '../util'

/** Registers the 2-Piece bonus and `data`. */
export function registerDisc(
  sheet: DiscSetKey,
  ...data: (TagMapNodeEntry | TagMapNodeEntries)[]
): TagMapNodeEntries {
  return registerEquipment<Tag>(sheet, entriesForDisc(sheet), ...data)
}

/**
 * The check that a 4-Piece effect needs.
 * @returns `gate` makes a value 0 without 4 pieces, `shown` hides a listing
 * without them. `buff` uses `shown`. Wrap the value in `gate`.
 */
export function discBuffs(key: DiscSetKey) {
  const count = own.common.count.sheet(key)
  const shown = cmpGE(count, 4, 'infer', '')
  return {
    gate: (value: NumNode | number) => cmpGE(count, 4, value),
    shown,
    buff: (name: string, entries: TagMapNodeEntry | TagMapNodeEntries) =>
      registerBuff(name, entries, shown),
  }
}

export function entriesForDisc(key: DiscSetKey): TagMapNodeEntries {
  const discCount = own.common.count.sheet(key)
  const showCond2Set = cmpGE(discCount, 2, 'infer', '')
  // These two-piece bonuses need damage types that disc2pEffect cannot express.
  if (key === 'ShadowHarmony')
    return [
      ...registerBuff(
        'set2_dash',
        ownBuff.initial.dmg_.addWithDmgType('dash', cmpGE(discCount, 2, 0.15)),
        showCond2Set
      ),
      ...registerBuff(
        'set2_aftershock',
        ownBuff.initial.dmg_.addWithDmgType(
          'aftershock',
          cmpGE(discCount, 2, 0.15)
        ),
        showCond2Set
      ),
    ]
  if (key === 'DawnsBloom')
    return registerBuff(
      'set2_basic_dmg_',
      ownBuff.initial.dmg_.addWithDmgType('basic', cmpGE(discCount, 2, 0.15)),
      showCond2Set
    )

  const dataGen = disc2pEffect[key]

  return Object.entries(dataGen).flatMap(([stat, value]) =>
    registerBuff(
      'set2',
      getStatFromStatKey(ownBuff.initial, stat).add(cmpGE(discCount, 2, value)),
      showCond2Set
    )
  )
}

/**
 * The entries of one bonus that covers several damage types. A hit with two of
 * the `types` gets it once, through its `damageType1`.
 */
export function sharedDmgTypeBonus(
  stat: Read,
  types: readonly DamageType[],
  value: NumNode
): TagMapNodeEntries {
  const asSecondType = types.reduce<NumNode>(
    (value, type) => cmpNE(tagVal('damageType1'), type, value),
    value
  )
  return types.flatMap((type) => {
    const [primary, secondary] = stat.withDmgType(type)
    return [primary.add(value), secondary.add(asSecondType)]
  })
}
