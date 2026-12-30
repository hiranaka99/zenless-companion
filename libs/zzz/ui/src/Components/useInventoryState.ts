import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { useLayoutEffect, useState } from 'react'

// Inventory tabs are separate routes. Keep their working state for the life
// of the open database, without adding anything to storage or exports.
export function inventoryState<T>(initial: T) {
  const saved = new WeakMap<ZzzDatabase, T>()
  return function useInventoryState(override?: T) {
    const { database } = useDatabaseContext()
    const [source, setSource] = useState(database)
    const [value, setValue] = useState(
      () => override ?? saved.get(database) ?? initial
    )
    if (source !== database) {
      setSource(database)
      setValue(() => override ?? saved.get(database) ?? initial)
    }
    useLayoutEffect(() => {
      saved.set(database, value)
    }, [database, value])
    return [value, setValue] as const
  }
}
