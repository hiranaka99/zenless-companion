import type { TriggerString } from '@zenless-companion/common/database'
import { deepFreeze, objKeyMap } from '@zenless-companion/common/util'
import type { CharacterKey, DiscSlotKey } from '@zenless-companion/zzz/consts'
import { allDiscSlotKeys, skillByLevel } from '@zenless-companion/zzz/consts'
import type { ICharacter } from '@zenless-companion/zzz/schema'
import {
  isUnknownStoredCharacter,
  parseCharacter,
} from '@zenless-companion/zzz/schema'
import type { ICachedCharacter } from '../../Interfaces'
import type { ZzzDatabase } from '../Database'
import { DataManager } from '../DataManager'

export class CharacterDataManager extends DataManager<
  CharacterKey,
  'characters',
  ICachedCharacter,
  ICharacter
> {
  constructor(database: ZzzDatabase) {
    super(database, 'characters')
  }
  // During construction there are no observers. Keep each Agent mutable
  // until all gear managers have resolved occupants, then freeze it once.
  private attaching = false
  attachEquipment(hydrate: () => void) {
    this.attaching = true
    try {
      hydrate()
    } finally {
      this.attaching = false
      for (const key of this.keys) deepFreeze(this.get(key))
    }
  }
  protected override cache(key: CharacterKey, character: ICachedCharacter) {
    super.cache(key, character, this.attaching ? 0 : 6)
  }
  protected override isUnknownStored(value: unknown) {
    return isUnknownStoredCharacter(value)
  }
  override validate(obj: unknown) {
    return parseCharacter(obj)
  }
  protected override setCurrent(
    key: CharacterKey,
    value: ICharacter,
    reason: 'new' | 'update'
  ) {
    // Planning may introduce a teammate who isn't in the captured roster.
    if (this.get(key) && this.database.inventoryLocked()) return false
    return super.setCurrent(key, value, reason)
  }

  override toCache(storageObj: ICharacter, id: CharacterKey): ICachedCharacter {
    const oldChar = this.get(id)
    return {
      // Gear managers attach equipment after the character is created.
      equippedDiscs:
        oldChar?.equippedDiscs ?? objKeyMap(allDiscSlotKeys, () => ''),
      equippedWengine: oldChar?.equippedWengine ?? '',
      ...storageObj,
    }
  }
  override deCache({
    equippedDiscs,
    equippedWengine,
    ...character
  }: ICachedCharacter): ICharacter {
    return character
  }
  private updateEquipment(key: CharacterKey, character: ICachedCharacter) {
    this.cache(key, character)
    this.trigger(key, 'update', character)
  }
  // These overrides allow CharacterKey to be used as id.
  // This assumes we only support one copy of a character in a DB.
  override toStorageKey(key: string): string {
    return `${this.goKeySingle}_${key}`
  }
  override toCacheKey(key: string): CharacterKey {
    return key.split(`${this.goKeySingle}_`)[1] as CharacterKey
  }

  getOrCreate(key: CharacterKey): ICachedCharacter {
    if (!this.get(key)) {
      this.setNeeded(key, initialCharacterData(key))
    }
    return this.get(key) as ICachedCharacter
  }

  triggerCharacter(key: CharacterKey, reason: TriggerString) {
    this.trigger(key, reason, this.get(key))
  }

  protected override canRemove() {
    return this.database.canEditInventory()
  }
  protected override removeCurrent(
    key: CharacterKey,
    notify: boolean
  ): ICachedCharacter | undefined {
    const char = this.get(key)
    if (!char) return undefined
    return this.database.dbMeta.batchEdits(() => {
      for (const discKey of Object.values(char.equippedDiscs)) {
        const disc = this.database.discs.get(discKey)
        if (discKey && disc && disc.location === key)
          this.database.discs.setCached(discKey, { ...disc, location: '' })
      }
      const wengine = this.database.wengines.get(char.equippedWengine)
      if (char.equippedWengine && wengine && wengine.location === key)
        this.database.wengines.setCached(char.equippedWengine, {
          ...wengine,
          location: '',
        })
      const { generatedBuildList } = this.database
      for (const { id } of generatedBuildList.savedBuilds(key))
        generatedBuildList.remove(id)

      return super.removeCurrent(key, notify)
    })
  }

  /**
   * **Caution**:
   * This does not update the `location` on wengine
   * This function should be use internally for database to maintain cache on ICharacter.
   */
  setEquippedWengine(
    key: CharacterKey,
    equippedWengine: ICachedCharacter['equippedWengine']
  ) {
    const char = super.get(key)
    if (!char) return
    if (this.attaching) char.equippedWengine = equippedWengine
    else this.updateEquipment(key, { ...char, equippedWengine })
  }

  /**
   * **Caution**:
   * This does not update the `location` on disc
   * This function should be use internally for database to maintain cache on ICachedCharacter.
   */
  setEquippedDisc(key: CharacterKey, slotKey: DiscSlotKey, discId: string) {
    const char = super.get(key)
    if (!char) return
    if (this.attaching) {
      char.equippedDiscs[slotKey] = discId
      return
    }
    const equippedDiscs = { ...char.equippedDiscs, [slotKey]: discId }
    this.updateEquipment(key, { ...char, equippedDiscs })
  }
}

/** Fully trained, as most Agents that a player adds by hand are for endgame. */
export function initialCharacterData(key: CharacterKey): ICachedCharacter {
  const level = 60
  const skill = skillByLevel(level)
  return {
    key,
    level,
    core: 6,
    promotion: 0,
    mindscape: 0,
    potential: 0,
    dodge: skill,
    basic: skill,
    chain: skill,
    special: skill,
    assist: skill,
    equippedDiscs: objKeyMap(allDiscSlotKeys, () => ''),
    equippedWengine: '',
  }
}
