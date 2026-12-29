import { deepFreeze } from '@zenless-companion/common/util'
import type { IZZZDatabase } from '../../Interfaces'
import {
  type AccountData,
  type AccountDataBlock,
  decodePulls,
  encodePulls,
  type LiveAccountMerge,
  mergeAccountData,
  type PullHistory,
  parseAccountData,
  parseAccountParts,
  parseStoredPulls,
  type StoredPullHistory,
  writeAccountData,
} from '../accountData'
import type { ZzzDatabase } from '../Database'
import { DataEntry } from '../DataEntry'

export type AccountDataResult = {
  received: AccountDataBlock
  /** Pulls that this slot didn't have. */
  newPulls: number
  pullsBefore: number
  /** The slot held another account's data, which is now gone. */
  otherAccount: boolean
  changed: boolean
}

/**
 * Items, Bangboo, signal channels and the rest of what ZZZ-Fetcher reports
 * besides gear and Agents. The pull history is stored on its own, because items
 * change all the time. This entry reads and writes both.
 */
export class AccountDataEntry extends DataEntry<'accountData', AccountData> {
  constructor(database: ZzzDatabase, initial?: AccountData) {
    super(database, 'accountData', () => ({}), initial)
  }
  override validate(obj: unknown) {
    return parseAccountParts(obj)
  }
  private get block(): AccountDataBlock {
    const pullHistory = this.database.pullHistory.get()
    const { channels, pulls } = pullHistory
    const hasHistory = channels.length || pulls.length
    return { ...this.data, ...(hasHistory && { pullHistory }) }
  }
  get isEmpty() {
    return !Object.keys(this.block).length
  }
  /**
   * Merges the `accountData` block of a file or Live Import into this slot.
   * Undefined if it can't be read. Throws if the browser can't store it.
   */
  receive(
    raw: unknown,
    live?: LiveAccountMerge
  ): AccountDataResult | undefined {
    const received = parseAccountData(raw)
    if (!received || !this.database.isCurrent()) return undefined
    return this.merge(received, live)
  }
  /** Upload options affect gear, never the account. Stage the same frozen
   * result until either of the source entries changes between previews. */
  static preparePreview(raw: unknown) {
    const received = deepFreeze(parseAccountData(raw))
    let cached:
      | {
          account: AccountData
          pulls: PullHistory
          mergedAccount: AccountData
          mergedPulls: PullHistory
          result: AccountDataResult
        }
      | undefined
    return (db: ZzzDatabase) => {
      if (!received) return undefined
      if (!db.isStaging) throw new Error('Expected an upload preview')
      const account = db.accountData.get()
      const pulls = db.pullHistory.get()
      if (cached && cached.account === account && cached.pulls === pulls) {
        db.accountData.data = cached.mergedAccount
        db.pullHistory.data = cached.mergedPulls
        return { ...cached.result }
      }
      const result = db.accountData.merge(received)
      cached = {
        account,
        pulls,
        mergedAccount: db.accountData.get(),
        mergedPulls: db.pullHistory.get(),
        result,
      }
      return { ...result }
    }
  }
  private merge(
    received: AccountDataBlock,
    live?: LiveAccountMerge
  ): AccountDataResult {
    const stored = this.block
    const { data, otherAccount } = mergeAccountData(stored, received, live)
    const { pullHistory = { channels: [], pulls: [] }, ...parts } = data
    // The pulls go first, as only they may be impossible to read again.
    const newHistory =
      (otherAccount || !!received.pullHistory) &&
      this.database.pullHistory.replace(pullHistory)
    const changed = this.replace(parts) || newHistory
    const pullsBefore = stored.pullHistory?.pulls.length ?? 0
    return {
      received,
      newPulls: pullHistory.pulls.length - (otherAccount ? 0 : pullsBefore),
      pullsBefore,
      otherAccount,
      changed,
    }
  }
  override exportZOOD(zoodDb: IZZZDatabase) {
    if (!this.isEmpty) zoodDb[this.dataKey] = writeAccountData(this.block)
  }
  /** Uploads use `receive` or the staged `preparePreview` path. Both validate
   * with `parseAccountData` and report the result of the same merge. */
  override importZOOD() {}
}

/** Written and exported by `AccountDataEntry`. */
export class PullHistoryEntry extends DataEntry<
  'pullHistory',
  PullHistory,
  StoredPullHistory
> {
  constructor(database: ZzzDatabase, initial?: PullHistory) {
    super(database, 'pullHistory', () => ({ channels: [], pulls: [] }), initial)
  }
  override validate(obj: unknown) {
    return parseStoredPulls(obj)
  }
  override toCache(stored: StoredPullHistory) {
    return decodePulls(stored)
  }
  override deCache(history: PullHistory) {
    return encodePulls(history)
  }
  override exportZOOD() {}
  override importZOOD() {}
}
