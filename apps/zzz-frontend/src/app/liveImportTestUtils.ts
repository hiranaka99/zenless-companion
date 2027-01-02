import { loadLiveImport, type ZzzDatabase } from '@zenless-companion/zzz/db'
import initial from '@zenless-companion/zzz/db/liveImport/examples/01-initial-connection.json'
import { expect, onTestFinished } from 'vitest'
import { stubFetcher } from './liveImportFetcher'

/** Links the inventory to a game without any gear, until the test ends. */
export async function linkEmptyInventory(database: ZzzDatabase) {
  stubFetcher()
  localStorage.setItem('zzzLiveImportEnabled', 'true')
  onTestFinished(() => localStorage.removeItem('zzzLiveImportEnabled'))
  await loadLiveImport()
  const empty = {
    ...initial.steps.at(-1)!.message,
    agents: [],
    discs: [],
    wengines: [],
  }
  const review = database.liveImport.preview(empty)
  if (typeof review === 'string') throw Error(review)
  expect(database.liveImport.apply(empty, review)).toBe('applied')
}
