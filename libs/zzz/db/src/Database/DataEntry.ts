import { DataEntryBase } from '@zenless-companion/common/database'
import { deepFreeze } from '@zenless-companion/common/util'
import type { IZenlessObjectDescription, IZZZDatabase } from '../Interfaces'
import type { ZzzDatabase } from './Database'

// Hydration, replacements and slot snapshots share immutable entries.
const serialized = new WeakMap<object, string>()

export class DataEntry<
  Key extends string,
  Value extends object,
  Stored = Value,
> extends DataEntryBase<Key, Key, Value, Stored, ZzzDatabase> {
  constructor(
    database: ZzzDatabase,
    key: Key,
    init: (db: ZzzDatabase) => Stored,
    initial?: Value
  ) {
    super(database, key, init, key, initial)
  }
  protected override serialize(value: Value) {
    const cached = serialized.get(value)
    if (cached !== undefined) return cached
    const raw = super.serialize(value)
    if (Object.isFrozen(value)) serialized.set(value, raw)
    return raw
  }
  override set(
    value: Partial<Stored> | ((v: Stored) => Partial<Stored> | undefined)
  ) {
    // A cached patch must never write an older generation back to the live slot.
    return this.database.isCurrent() && super.set(value)
  }
  /**
   * Unlike `set`, drops what is left out. False if nothing changed, and a
   * failed write throws before anything does.
   */
  replace(value: Value) {
    if (!this.database.isCurrent()) return false
    const key = this.toStorageKey()
    const stored = this.serialize(value)
    if (stored === this.serialize(this.data)) return false
    this.database.storage.setString(key, stored)
    this.data = deepFreeze(value)
    serialized.set(value, stored)
    this.trigger('update', value)
    return true
  }
  override clear() {
    if (this.database.isCurrent()) super.clear()
  }
  exportZOOD(zoodDb: IZZZDatabase) {
    zoodDb[this.dataKey] = this.data
  }
  importZOOD(
    zoodDb: IZenlessObjectDescription & { [k in Key]?: Partial<Stored> }
  ) {
    const data = zoodDb[this.dataKey]
    if (data) this.set(data)
  }
  override toStorageKey(): string {
    return `${this.database.keyPrefix}_${this.key}`
  }
}
