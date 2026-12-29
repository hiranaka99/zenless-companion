import type { WengineKey } from '@zenless-companion/zzz/consts'
import type { IWengine } from '@zenless-companion/zzz/schema'
import {
  isUnknownStoredWengine,
  parseWengine,
} from '@zenless-companion/zzz/schema'
import type { ICachedWengine } from '../../Interfaces/IDbWengine'
import type { ZzzDatabase } from '../Database'
import { EquipmentDataManager } from '../DataManager'
import { prioritizeLocation } from './prioritizeLocation'

type WengineStats = Pick<IWengine, 'key' | 'level' | 'modification' | 'phase'>

export function wengineStatsChanged(old: WengineStats, wengine: WengineStats) {
  return (
    old.key !== wengine.key ||
    old.level !== wengine.level ||
    old.modification !== wengine.modification ||
    old.phase !== wengine.phase
  )
}

export class WengineDataManager extends EquipmentDataManager<
  'wengines',
  ICachedWengine,
  IWengine
> {
  constructor(database: ZzzDatabase) {
    super(database, 'wengines')
  }

  protected override isUnknownStored(value: unknown) {
    return isUnknownStoredWengine(value)
  }
  override validate(obj: unknown): IWengine | undefined {
    return parseWengine(obj)
  }
  override toCache(
    storageObj: IWengine,
    id: string
  ): ICachedWengine | undefined {
    const newWengine = { ...storageObj, id }
    const oldWengine = super.get(id)
    if (oldWengine && oldWengine.key !== newWengine.key)
      this.database.liveImport.forget(id)
    // During initialization of the database, if you import wengines with location without a corresponding character, the char will be generated here.
    if (newWengine.location !== oldWengine?.location) {
      const prevChar = oldWengine?.location
        ? this.database.chars.getOrCreate(oldWengine.location)
        : undefined
      const newChar = newWengine.location
        ? this.database.chars.getOrCreate(newWengine.location)
        : undefined

      // previously equipped wengine at new location
      const prevWengine = super.get(newChar?.equippedWengine)

      //current prevWengine <-> newChar  && newWengine <-> prevChar
      //swap to prevWengine <-> prevChar && newWengine <-> newChar(outside of this if)

      if (prevWengine)
        super.setCached(prevWengine.id, {
          ...prevWengine,
          location: prevChar?.key ?? '',
        })

      if (newChar)
        this.database.chars.setEquippedWengine(newChar.key, newWengine.id)
      if (prevChar)
        this.database.chars.setEquippedWengine(
          prevChar.key,
          prevWengine?.id ?? ''
        )
    } else if (
      newWengine.location &&
      wengineStatsChanged(oldWengine, newWengine)
    )
      this.database.chars.triggerCharacter(newWengine.location, 'update')
    return newWengine
  }
  override deCache(wengine: ICachedWengine): IWengine {
    const { key, level, modification, phase, location, lock } = wengine
    return { key, level, modification, phase, location, lock }
  }

  new(value: IWengine): string {
    const id = this.generateKey()
    this.set(id, value)
    return id
  }
  protected override removeCurrent(
    id: string,
    notify: boolean
  ): ICachedWengine | undefined {
    if (this.get(id))
      this.database.generatedBuildList.removeGear('wengines', id)
    const wengine = super.removeCurrent(id, notify)
    if (wengine?.location)
      this.database.chars.setEquippedWengine(wengine.location, '')
    return wengine
  }

  matchCandidate(gear: IWengine, id: string) {
    const copy = this.get(id)
    return copy &&
      copy.key === gear.key &&
      copy.level <= gear.level &&
      copy.modification <= gear.modification &&
      copy.phase <= gear.phase
      ? copy
      : undefined
  }

  findDups(
    wengine: IWengine,
    idList = this.keys
  ): { duplicated: ICachedWengine[]; upgraded: ICachedWengine[] } {
    const duplicated: ICachedWengine[] = []
    const upgraded: ICachedWengine[] = []
    for (const id of idList) {
      const copy = this.matchCandidate(wengine, id)
      if (!copy) continue
      if (wengineStatsChanged(copy, wengine)) upgraded.push(copy)
      else duplicated.push(copy)
    }
    return {
      duplicated: prioritizeLocation(duplicated, wengine.location),
      upgraded: prioritizeLocation(upgraded, wengine.location),
    }
  }
}

export const initialWengine = (key: WengineKey): ICachedWengine => ({
  id: '',
  key,
  level: 60,
  modification: 5,
  phase: 1,
  location: '',
  lock: false,
})
