import { useDataManagerBase } from '@zenless-companion/common/database-ui'
import { useDatabaseContext } from '../context'

export function useWengine(wengineId?: string) {
  const { database } = useDatabaseContext()
  return useDataManagerBase(database.wengines, wengineId)
}
