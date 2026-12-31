import { shallowCompareObj } from '@zenless-companion/common/util'
import {
  isOutdated,
  type LiveImportPreview,
  loadLiveImport,
  slotAccount,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react'
import { useDatabaseContext } from '../context'
import { useOutdated } from '../hooks'
import type {
  LiveImportState,
  LiveImportTransport,
  ReceivedAccountData,
} from './client'
import { isLiveImportOrigin } from './origin'
import type { LiveDelta } from './wire'

let client: typeof import('./client.js') | undefined
export async function loadLiveImportClient() {
  const [module] = await Promise.all([import('./client.js'), loadLiveImport()])
  client = module
}

// localStorage is origin-scoped. Keep the opt-in outside slot data and backups.
const preference = 'zzzLiveImportEnabled'
type ImportState = LiveImportState & {
  // While live, only the verified account is displayed. The latest full
  // inventory stays in the socket state for catch-up after a slot switch.
  liveAccountId?: string
  linkedSlot?: number
  problem?: 'failed' | 'stale' | 'unknownItems'
  /** The keys that this version doesn't know, as they arrived. */
  unknownItems?: string[]
}
function refused(
  result: 'invalid' | 'unknown',
  { liveImport }: ZzzDatabase,
  { snapshot }: LiveImportState
): ImportState {
  if (result === 'invalid') return { status: 'invalidMessage' }
  return {
    status: 'paused',
    problem: 'unknownItems',
    unknownItems: snapshot && liveImport.unknownItems(snapshot),
  }
}
/** Why a review can't go on, for a result other than a plan or "applied". */
export function reviewError(result: string) {
  if (result === 'invalid') return 'invalidMessage'
  if (result === 'unknown') return 'unknownItems'
  return result === 'failed' ? 'failed' : 'changed'
}
export type ReviewError = ReturnType<typeof reviewError>
type LiveImportContextValue = ImportState & {
  managed: false | 'real' | 'synthetic'
  enabled: boolean
  followsGameSync: boolean
  setEnabled: (enabled: boolean) => void
  confirm: (review: LiveImportPreview) => Promise<'applied' | ReviewError>
}
const LiveImportContext = createContext<LiveImportContextValue | null>(null)
// Inventory rows only need to rerender when the lock changes, not for each
// snapshot or connection status update.
const InventoryAccess = createContext<'off' | 'unlinked' | 'linked'>('off')

export function useFollowsGameSync() {
  return useContext(LiveImportContext)?.followsGameSync ?? false
}

export function useInventoryLocked(slot?: { accountId?: string }) {
  const access = useContext(InventoryAccess)
  return slot ? access !== 'off' && !!slot.accountId : access === 'linked'
}

/** A socket following a different slot cannot vouch for this inventory. */
export function useLiveImportStatus() {
  const state = useContext(LiveImportContext)
  const { database } = useDatabaseContext()
  if (!state?.enabled) return 'off'
  if (
    state.status === 'live' &&
    state.liveAccountId !== database.liveImport.accountId
  )
    return 'paused'
  return state.status
}

export function useLiveImport() {
  const context = useContext(LiveImportContext)
  if (!context) throw new Error('Missing LiveImportProvider')
  return context
}

/** Only a native selection has a window-scoped opt-in token. */
export type LiveImportSource =
  | { kind: 'hosted' }
  | { kind: 'pending' }
  | { kind: 'standalone'; session: string }
  | {
      kind: 'managed'
      session: string
      transport: LiveImportTransport
      syncing?: boolean
    }

export function LiveImportProvider({
  children,
  source = { kind: 'hosted' },
}: {
  children: ReactNode
  source?: LiveImportSource
}) {
  const supported =
    source.kind !== 'pending' && isLiveImportOrigin(window.origin)
  // A native Run owns its subscription. Never inherit a saved switch from
  // standalone Fetcher, or persist the Run as consent for a later session.
  const syncing = source.kind === 'managed' ? source.syncing : undefined
  const followsGameSync = syncing !== undefined || source.kind === 'pending'
  const transport = source.kind === 'managed' ? source.transport : undefined
  const managed = !!transport && (transport.realCapture ? 'real' : 'synthetic')
  const { database, databases, setBackgroundSync } = useDatabaseContext()
  const storage = source.kind === 'hosted' ? localStorage : sessionStorage
  const token = 'session' in source ? source.session : 'true'
  // Read again at commit time. A storage event can arrive after a write.
  const isLiveImportEnabled = useCallback(
    () => supported && (syncing ?? storage.getItem(preference) === token),
    [storage, supported, token, syncing]
  )
  const [optIn, setOptIn] = useState(() =>
    supported ? storage.getItem(preference) : null
  )
  const enabled = supported && (syncing ?? optIn === token)
  // The setting is shared with the newer tab, so leave it as it is.
  const outdated = useOutdated()
  const connected = enabled && !outdated
  const [ready, setReady] = useState(!!client)
  const [state, setState] = useReducer(
    (previous: ImportState, next: ImportState) =>
      shallowCompareObj(previous, next) ? previous : next,
    { status: 'connecting' }
  )
  const latest = useRef<() => LiveImportState>(() => state)
  // Only the lease holder gets inventory frames. Keep following revisions
  // while it has a snapshot, including while waiting for a slot swap back.
  const following =
    connected &&
    (state.status === 'live' ||
      state.status === 'paused' ||
      state.status === 'reviewRequired')
  useLayoutEffect(() => {
    if (!following) return
    setBackgroundSync(true)
    return () => setBackgroundSync(false)
  }, [following, setBackgroundSync])
  // A restored cursor alone cannot vouch for a rejected or missing snapshot
  // on this connection. Only advance a database that accepted its base.
  const synced = useRef<typeof database | undefined>(undefined)
  useLayoutEffect(() => {
    database.liveImportEnabled = isLiveImportEnabled
    return () => database.liveImport.cancel()
  }, [database, isLiveImportEnabled])

  useEffect(() => {
    if (!supported) return
    const refresh = () => setOptIn(storage.getItem(preference))
    function sync(event: StorageEvent) {
      if (event.key === preference || event.key === null) refresh()
    }
    window.addEventListener('storage', sync)
    window.addEventListener('pageshow', refresh)
    refresh()
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('pageshow', refresh)
    }
  }, [supported, storage])
  const { isActive, linkedSlot } = useMemo(() => {
    function isActive() {
      return connected && database.isActive() && isLiveImportEnabled()
    }
    function linkedSlot(accountId: string) {
      if (database.liveImport.accountId === accountId) return database.dbIndex
      for (const index of databases.keys()) {
        const slot = index + 1
        if (slot === database.dbIndex) continue
        const linked = slotAccount(slot)
        if (linked === null) return null
        if (linked === accountId) return slot
      }
      return undefined
    }
    return { isActive, linkedSlot }
  }, [connected, database, databases, isLiveImportEnabled])
  const receiveDelta = useEffectEvent(
    (changes: LiveDelta, current: () => LiveImportState) => {
      if (synced.current !== database || !isActive()) return false
      const result = database.liveImport.applyDelta(changes)
      if (result === 'snapshot-required') return false
      latest.current = current
      if (result === 'applied' || result === 'duplicate')
        setState({ status: 'live', liveAccountId: changes.account.id })
      else {
        synced.current = undefined
        if (result === 'invalid' || result === 'unknown')
          setState(refused(result, database, current()))
        else setState({ ...current(), status: 'paused', problem: result })
      }
      return true
    }
  )
  // A new slot or a failed write needs all parts received since login.
  // Once caught up, only save what changed in this frame.
  const accountData = useRef<() => ReceivedAccountData | undefined>(
    () => undefined
  )
  const caughtUp = useRef<
    | {
        database: ZzzDatabase
        accountId: string
        verifiedAgents: boolean
      }
    | undefined
  >(undefined)
  function saveAccountData(delta?: ReceivedAccountData) {
    const current = accountData.current()
    const previous = caughtUp.current
    const synced =
      previous?.database === database &&
      previous.accountId === current?.accountId
    if (!delta && synced) return
    caughtUp.current = undefined
    if (
      !current ||
      current.accountId !== database.liveImport.accountId ||
      !isActive()
    )
      return
    try {
      // Until this account has supplied Agent dates, those in the slot
      // might still belong to its previous owner.
      const verifiedAgents = synced && previous.verifiedAgents
      const result =
        synced && delta
          ? database.accountData.receive(delta.data, {
              verifiedAgents,
              accumulated: current.data,
            })
          : database.accountData.receive(current.data)
      caughtUp.current = {
        database,
        accountId: current.accountId,
        verifiedAgents: verifiedAgents || !!result?.received.agents?.length,
      }
    } catch {
      // Retry the accumulated data on the next update.
    }
  }
  const receiveAccountData = useEffectEvent(
    (
      received: ReceivedAccountData,
      current: () => ReceivedAccountData | undefined
    ) => {
      accountData.current = current
      saveAccountData(received)
    }
  )
  const catchUpAccountData = useEffectEvent(() => saveAccountData())
  const receive = useEffectEvent((next: LiveImportState) => {
    synced.current = undefined
    latest.current = () => next
    const { snapshot } = next
    if (!snapshot) return setState(next)
    if (!isActive()) return setState({ status: 'paused', problem: 'stale' })
    const linked = linkedSlot(snapshot.account.id)
    if (linked === null)
      return setState({ status: 'paused', problem: 'failed' })
    if (linked && linked !== database.dbIndex)
      return setState({
        status: 'paused',
        snapshot,
        linkedSlot: linked,
      })
    if (!database.liveImport.accountId) return setState(next)
    if (linked !== database.dbIndex)
      return setState({ status: 'paused', snapshot })
    const result = database.liveImport.apply(
      snapshot,
      undefined,
      next.receivedAt
    )
    if (result === 'invalid' || result === 'unknown')
      return setState(refused(result, database, next))
    if (result === 'applied' || result === 'duplicate') {
      synced.current = database
      return setState({ status: 'live', liveAccountId: snapshot.account.id })
    }
    setState({
      status: 'paused',
      snapshot,
      problem: result === 'failed' ? 'failed' : 'stale',
    })
  })
  // Wait for the new slot's backup and cross-tab listeners before catching
  // up. The tab that initiated a swap can itself be on standby.
  useEffect(() => {
    if (!connected || !ready || !database.isActive()) return
    // Backfill pre-index slots once before the socket delivers any inventory.
    for (const index of databases.keys())
      if (index + 1 !== database.dbIndex) slotAccount(index + 1, true)
    const current = latest.current()
    if (current.snapshot) receive(current)
  }, [database, databases, connected, ready])
  // The account data can come before its slot is linked or active.
  const { liveAccountId } = state
  useEffect(() => {
    if (connected && database.liveImport.accountId === liveAccountId)
      catchUpAccountData()
  }, [database, connected, liveAccountId])
  useLayoutEffect(() => {
    if (!connected) {
      accountData.current = () => undefined
      caughtUp.current = undefined
      receive({ status: 'connecting' })
      return
    }
    if (ready && client)
      return client.connectLiveImport(
        transport ?? window.origin,
        receive,
        receiveDelta,
        receiveAccountData
      )
    let cancelled = false
    loadLiveImportClient().then(
      () => {
        if (!cancelled) setReady(true)
      },
      () => {
        if (!cancelled) receive({ status: 'disconnected' })
      }
    )
    return () => {
      cancelled = true
    }
  }, [connected, ready, transport])

  const value = useMemo<LiveImportContextValue>(() => {
    function toggle(next: boolean) {
      if (followsGameSync || !supported || isOutdated()) return
      if (next) storage.setItem(preference, token)
      else storage.removeItem(preference)
      setOptIn(next ? token : null)
    }
    const confirm: LiveImportContextValue['confirm'] = async (review) => {
      const { snapshot } = state
      if (!snapshot) return 'changed'
      // A socket event may retire the review before React renders, including
      // while the backup is compressing. Check the lease and slot again at commit.
      const current = () =>
        latest.current().snapshot === snapshot &&
        isActive() &&
        database.dbIndex === review.slot &&
        linkedSlot(snapshot.account.id) === undefined
      if (!current()) return 'changed'
      const applying = database.liveImport.apply(
        snapshot,
        review,
        undefined,
        current
      )
      const result = typeof applying === 'string' ? applying : await applying
      if (result !== 'applied') return reviewError(result)
      if (latest.current().snapshot !== snapshot) return 'applied'
      synced.current = database
      setState({ status: 'live', liveAccountId: snapshot.account.id })
      return 'applied'
    }
    if (connected)
      return {
        ...state,
        managed,
        enabled,
        followsGameSync,
        setEnabled: toggle,
        confirm,
      }
    let status: LiveImportState['status'] = 'off'
    if (!supported) status = 'unsupported'
    else if (outdated) status = 'outdatedTab'
    return {
      status,
      managed,
      enabled,
      followsGameSync,
      setEnabled: toggle,
      confirm,
    }
  }, [
    managed,
    storage,
    token,
    followsGameSync,
    enabled,
    connected,
    outdated,
    supported,
    state,
    isActive,
    database,
    linkedSlot,
  ])
  return (
    <LiveImportContext.Provider value={value}>
      <InventoryAccess
        value={
          !enabled
            ? 'off'
            : database.liveImport.accountId
              ? 'linked'
              : 'unlinked'
        }
      >
        {children}
      </InventoryAccess>
    </LiveImportContext.Provider>
  )
}
