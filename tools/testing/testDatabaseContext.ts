import type { ZzzDatabase } from '@zenless-companion/zzz/db'

export function testDatabaseContext(database: ZzzDatabase) {
  return {
    database,
    databases: [database],
    setDatabase: () => {},
    reloadDatabases: () => {},
    setBackgroundSync: () => {},
  }
}
