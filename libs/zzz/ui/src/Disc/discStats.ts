import { getUnitStr, statValueString } from '@zenless-companion/common/util'
import {
  type DiscMainStatKey,
  type DiscSubStatKey,
  getDiscMainStatVal,
  getDiscSubStatBaseVal,
  statKeyTextMap,
} from '@zenless-companion/zzz/consts'
import type { IDisc } from '@zenless-companion/zzz/schema'

// Discs have these both as a number and as a percentage.
const percentages = new Set<string>(['hp_', 'atk_', 'def_'])

export function discStatName(key: DiscMainStatKey | DiscSubStatKey) {
  const name = statKeyTextMap[key] ?? key
  return percentages.has(key) ? `${name}${getUnitStr(key)}` : name
}

export function discMainValue({
  rarity,
  mainStatKey,
  level,
}: Pick<IDisc, 'rarity' | 'mainStatKey' | 'level'>) {
  return statValueString(
    getDiscMainStatVal(rarity, mainStatKey, level),
    mainStatKey
  )
}

/** The substats that a disc has, as the game shows them. */
export function discSubstats({
  rarity,
  substats,
}: Pick<IDisc, 'rarity' | 'substats'>) {
  return substats.flatMap(({ key, upgrades }) =>
    key && upgrades
      ? {
          key: key as DiscSubStatKey,
          value: statValueString(
            getDiscSubStatBaseVal(key, rarity) * upgrades,
            key
          ),
          upgrades: upgrades - 1,
        }
      : []
  )
}
