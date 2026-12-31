import { SandboxStorage } from '@zenless-companion/common/database'
import { ZzzDatabase } from '@zenless-companion/zzz/db'
import { DatabaseContext } from '@zenless-companion/zzz/db-ui'
import { getRecommendedDiscs } from '@zenless-companion/zzz/stats/recommended-discs'
import { upgradeItems } from '@zenless-companion/zzz/stats/upgrades'
import { type ReactNode, useState } from 'react'
import { sampleAccount } from '../../sampleAccount.mjs'

export function demoDatabase() {
  const storage = new SandboxStorage()
  const materials = Object.keys(upgradeItems)
    .map(Number)
    .filter((id) => id >= 1000)
  for (const [key, value] of Object.entries(
    sampleAccount(materials, getRecommendedDiscs)
  ))
    storage.set(key, value)
  return new ZzzDatabase(1, storage)
}

// No slot switching, backup watcher, sync client or cross-tab writes.
export function DemoProvider({ children }: { children: ReactNode }) {
  const [context] = useState(() => {
    const database = demoDatabase()
    return {
      database,
      databases: [database],
      setDatabase: () => {},
      reloadDatabases: () => {},
      setBackgroundSync: () => {},
    }
  })
  return (
    <DatabaseContext.Provider value={context}>
      {children}
    </DatabaseContext.Provider>
  )
}
