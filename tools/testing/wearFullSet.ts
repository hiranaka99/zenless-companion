import {
  allDiscSlotKeys,
  type CharacterKey,
  type DiscSlotKey,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import type { IDisc } from '@zenless-companion/zzz/schema'

/** Gives an Agent six Lv. 15 discs without substats, and returns their IDs by slot. */
export const wearFullSet = (
  database: ZzzDatabase,
  location: CharacterKey,
  changes: Partial<Record<DiscSlotKey, Partial<IDisc>>> = {}
) =>
  allDiscSlotKeys.map((slotKey) =>
    database.discs.new({
      slotKey,
      rarity: 'S',
      level: 15,
      mainStatKey: discSlotToMainStatKeys[slotKey][0],
      setKey: slotKey <= '4' ? 'AstralVoice' : 'SwingJazz',
      location,
      lock: false,
      trash: false,
      substats: [],
      ...changes[slotKey],
    })
  )
