import { useDatabaseContext, useOutdated } from '@zenless-companion/zzz/db-ui'
import { useEffect } from 'react'

const storageKey = 'companion.mcp.v1'
let invitation: string | undefined

// Strip the private fragment before the router, telemetry or error UI sees it.
export function takeInvitation() {
  const match = /^#\/mcp-pair\/([a-f0-9]{64})$/.exec(location.hash)
  if (!match) return
  history.replaceState(history.state, '', '#/settings')
  invitation = match[1]
}

export function useCompanionBridge() {
  const { database } = useDatabaseContext()
  const outdated = useOutdated()
  useEffect(() => {
    if (outdated || !['127.0.0.1', 'localhost'].includes(location.hostname))
      return
    let stop: (() => void) | undefined
    let generation = 0
    function close() {
      generation++
      stop?.()
      stop = undefined
    }
    function connect() {
      close()
      const current = generation
      let key: string | null
      try {
        key = invitation ?? localStorage.getItem(storageKey)
      } catch {
        return
      }
      if (!key || !/^[a-f0-9]{64}$/.test(key)) return
      import('./bridge.js')
        .then(({ bridge }) => {
          if (generation !== current) return
          stop = bridge(database, key, !!invitation, (paired) => {
            invitation = undefined
            if (paired) localStorage.setItem(storageKey, paired)
            else if (localStorage.getItem(storageKey) === key)
              localStorage.removeItem(storageKey)
          })
        })
        .catch(() => {})
    }
    function storage(event: StorageEvent) {
      if (!event.key || event.key === storageKey) connect()
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) connect()
    }
    connect()
    window.addEventListener('storage', storage)
    window.addEventListener('pagehide', close)
    window.addEventListener('pageshow', restore)
    return () => {
      close()
      window.removeEventListener('storage', storage)
      window.removeEventListener('pagehide', close)
      window.removeEventListener('pageshow', restore)
    }
  }, [database, outdated])
}
