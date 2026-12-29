import type {
  DiscMainStatKey,
  DiscRarityKey,
  DiscSetKey,
  DiscSlotKey,
  DiscSubStatKey,
  LocationKey,
} from '@zenless-companion/zzz/consts'
import {
  allDiscRarityKeys,
  allDiscSlotKeys,
} from '@zenless-companion/zzz/consts'
import type { IDisc } from '@zenless-companion/zzz/schema'

export type DiscFilterOption = {
  discSetKeys: DiscSetKey[]
  rarity: DiscRarityKey[]
  levelLow: number
  levelHigh: number
  slotKeys: DiscSlotKey[]
  mainStatKeys: DiscMainStatKey[]
  substats: DiscSubStatKey[]
  locations: LocationKey[]
  showEquipped: boolean
  showInventory: boolean
  locked: Array<'locked' | 'unlocked'>
  lines: Array<1 | 2 | 3 | 4>
}

export function initialDiscFilterOption(): DiscFilterOption {
  return {
    discSetKeys: [],
    rarity: [...allDiscRarityKeys],
    levelLow: 0,
    levelHigh: 15,
    slotKeys: [...allDiscSlotKeys],
    mainStatKeys: [],
    substats: [],
    locations: [],
    showEquipped: true,
    showInventory: true,
    locked: ['locked', 'unlocked'],
    lines: [1, 2, 3, 4],
  }
}

const defaults = initialDiscFilterOption()

// The inventory parser drops empty substats. Malformed saved discs can still
// have more rows than any of the selectable counts.
const supportedLines = (disc: IDisc) =>
  disc.substats.length <= defaults.lines.length

/** Compile only the active criteria once per change. */
export function discFilter(options: DiscFilterOption) {
  const tests: ((disc: IDisc) => boolean)[] = []
  const slots = new Set(options.slotKeys)
  if (slots.size !== allDiscSlotKeys.length)
    tests.push((disc) => slots.has(disc.slotKey))
  const sets = new Set(options.discSetKeys)
  if (sets.size) tests.push((disc) => sets.has(disc.setKey))
  const mainStats = new Set(options.mainStatKeys)
  if (mainStats.size) tests.push((disc) => mainStats.has(disc.mainStatKey))
  const ranks = new Set(options.rarity)
  if (ranks.size !== allDiscRarityKeys.length)
    tests.push((disc) => ranks.has(disc.rarity))
  const { levelLow, levelHigh, showEquipped, showInventory } = options
  if (levelLow !== defaults.levelLow || levelHigh !== defaults.levelHigh)
    tests.push(({ level }) => levelLow <= level && level <= levelHigh)
  const locked = new Set(options.locked)
  if (locked.size !== defaults.locked.length)
    tests.push((disc) => locked.has(disc.lock ? 'locked' : 'unlocked'))
  if (!showEquipped || !showInventory) {
    const owners = new Set(options.locations)
    tests.push(({ location }) =>
      location ? showEquipped || owners.has(location) : showInventory
    )
  }
  for (const key of new Set(options.substats))
    tests.push(({ substats }) => substats.some((stat) => stat.key === key))
  const lines = new Set<number>(options.lines)
  if (lines.size !== defaults.lines.length)
    tests.push(({ substats }) => !substats.length || lines.has(substats.length))
  else if (!tests.length) return supportedLines
  else tests.push(supportedLines)

  return (disc: IDisc) => {
    for (const test of tests) if (!test(disc)) return false
    return true
  }
}
