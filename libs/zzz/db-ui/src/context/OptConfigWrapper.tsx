import { useDataManagerBase } from '@zenless-companion/common/database-ui'
import type { OptConfig } from '@zenless-companion/zzz/db'
import { createContext, useMemo } from 'react'
import { useDatabaseContext } from './DatabaseContext'

export const OptConfigContext = createContext({
  optConfigId: '',
  optConfig: {} as OptConfig,
})
export function OptConfigProvider({
  optConfigId,
  active = true,
  children,
}: {
  optConfigId: string
  active?: boolean
  children: React.ReactNode
}) {
  const { database } = useDatabaseContext()
  // Keep the panel's identity while hidden without following its edits.
  const liveConfig = useDataManagerBase(
    database.optConfigs,
    active ? optConfigId : ''
  )
  const providerValue = useMemo(
    () => ({
      optConfigId,
      optConfig: liveConfig ?? database.optConfigs.get(optConfigId)!,
    }),
    [database, optConfigId, liveConfig]
  )
  return (
    <OptConfigContext.Provider value={providerValue}>
      {children}
    </OptConfigContext.Provider>
  )
}
