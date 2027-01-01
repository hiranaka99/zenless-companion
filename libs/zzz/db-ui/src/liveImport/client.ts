import {
  isOutdated,
  type LiveSnapshot,
  trackInventory,
} from '@zenless-companion/zzz/db'
import {
  type CaptureStatus,
  decodeFrame,
  type LiveAccountData,
  type LiveDelta,
} from './wire'

/** Account data for a verified login. */
export type ReceivedAccountData = {
  accountId: string
  data: LiveAccountData['data']
}

/**
 * ZZZ-Fetcher lists what it offers beyond the first version in the build
 * metadata of its own. Older ones close the connection on a request that they
 * don't know.
 */
function offersAccountData(serverVersion: string) {
  return !!serverVersion.split('+')[1]?.split('.').includes('account-data')
}

export type LiveImportState = {
  status:
    | 'off'
    | 'connecting'
    | 'waitingForLogin'
    | 'waitingForInventory'
    | 'inventoryDelayed'
    | 'reviewRequired'
    | 'paused'
    | 'live'
    | 'invalidMessage'
    | 'resyncing'
    | 'outOfDate'
    | 'standby'
    | 'disconnected'
    | 'incompatible'
    | 'unsupported'
    | 'unverifiable'
    | 'outdatedTab'
  activeOrigin?: string
  /** Why a real managed capture went out of date, in Fetcher's words. */
  captureIssue?: Pick<
    Extract<CaptureStatus, { state: 'out_of_date' }>,
    'reason' | 'message'
  >
  snapshot?: LiveSnapshot
  /** Sequence that supplied each row of a folded snapshot. */
  receivedAt?: ReadonlyMap<string, number>
}

/** One ordered v1 stream. A replacement must start with a fresh handshake. */
export type LiveImportConnection = {
  onmessage?: ((event: MessageEvent) => void) | null
  onclose?: ((event: CloseEvent) => void) | null
  /** Receive-only subscriptions resynchronize by opening a fresh stream. */
  send?(data: string): void
  close(code?: number): void
}

export type LiveImportTransport = {
  origin: string
  /** The stream follows the game, not the scripted synthetic Run. */
  realCapture?: boolean
  open(): LiveImportConnection
}

export function connectLiveImport(
  source: string | LiveImportTransport,
  notify: (state: LiveImportState) => void,
  onDelta?: (changes: LiveDelta, current: () => LiveImportState) => boolean,
  onAccountData?: (
    received: ReceivedAccountData,
    current: () => ReceivedAccountData | undefined
  ) => void
) {
  // Keep only the run cursor across sockets. Each connection must obtain a
  // lease, ready status and a complete snapshot before publishing inventory.
  let runId: string | undefined
  let accountId: string | undefined
  let session = 0
  let minimumSeq = 0
  let staleThrough = 0
  let accountData: ReceivedAccountData | undefined
  const latestAccount = () => accountData
  let blocked: 'outOfDate' | 'unverifiable' | undefined
  const managed = typeof source !== 'string'
  const realCapture = managed && source.realCapture
  let captureIssue: LiveImportState['captureIssue']
  const origin = managed ? source.origin : source
  let current: LiveImportConnection | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  const initialDelay = managed ? 1000 : 3000
  let delay = initialDelay
  let disconnected = false
  let inventoryTimer: ReturnType<typeof setTimeout> | undefined
  let inventoryDelayed = false

  function clearInventoryWait() {
    clearTimeout(inventoryTimer)
    inventoryTimer = undefined
    inventoryDelayed = false
  }

  function publish(state: LiveImportState) {
    // A lease can arrive before login. Only time an actual game session.
    if (state.status !== 'waitingForInventory') clearInventoryWait()
    else if (session > 0 && (!managed || realCapture)) {
      if (inventoryDelayed) return notify({ status: 'inventoryDelayed' })
      if (inventoryTimer === undefined)
        inventoryTimer = setTimeout(() => {
          inventoryDelayed = true
          notify({ status: 'inventoryDelayed' })
        }, 15_000)
    }
    notify(state)
  }

  function resetCapture(id: number) {
    clearInventoryWait()
    session = id
    accountId = undefined
    blocked = undefined
    captureIssue = undefined
    minimumSeq = 0
    staleThrough = 0
    accountData = undefined
  }

  function retire() {
    current = undefined
    // Managed Account data belongs to this subscription's verified snapshot.
    // Keep only the sequence floor and login identity for the next handshake.
    if (managed) accountData = undefined
  }

  function stopRetry() {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', resume)
    window.removeEventListener('focus', resume)
  }
  function resume() {
    clearTimeout(timer)
    delay = initialDelay
    if (!document.hidden) probe()
  }
  function probe() {
    if (document.hidden) return
    stopRetry()
    connect()
  }
  function retry(resync = false) {
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('focus', resume)
    if (!document.hidden) {
      timer = setTimeout(probe, delay)
      if (!managed) delay = Math.min(delay * 2, 60_000)
    }
    if (resync) return publish({ status: 'resyncing' })
    if (!disconnected) publish({ status: 'disconnected' })
    disconnected = true
  }

  function connect() {
    // ZZZ-Fetcher serves one tab at a time. Leave it to the newer one.
    if (isOutdated()) return
    if (!disconnected) publish({ status: 'connecting' })
    let socket: LiveImportConnection
    try {
      socket = managed
        ? source.open()
        : new WebSocket('ws://127.0.0.1:23314/ws')
    } catch {
      return retry()
    }
    current = socket
    let active = false
    let accountOffered = false
    let clientId: string | undefined
    let ready = false
    let resyncing = false
    let snapshot: ReturnType<typeof trackInventory> | undefined

    function invalid(code = 4001) {
      retire()
      publish({ status: code === 4000 ? 'incompatible' : 'invalidMessage' })
      try {
        socket.close(code)
      } catch {
        // Browsers restrict scripted close codes (notably 1003 for binary frames).
        socket.close()
      }
    }

    socket.onclose = ({ code }) => {
      if (current !== socket) return
      retire()
      if (code === 4000) return publish({ status: 'incompatible' })
      if (code === 4001 || code === 1003)
        return publish({ status: 'invalidMessage' })
      retry()
    }
    socket.onmessage = ({ data }) => {
      if (current !== socket) return
      const message = decodeFrame(data)
      if (typeof message === 'number') return invalid(message)
      if (message.type === 'pong') return
      if (message.type === 'error') {
        if (message.code === 'incompatible_version') return invalid(4000)
        if (
          message.fatal ||
          message.code === 'invalid_message' ||
          message.code === 'internal_error'
        )
          return invalid()
        if (!active) return
        if (message.code === 'not_active_tab') {
          active = false
          snapshot = undefined
          return publish({ status: 'standby' })
        }
        if (!blocked) staleThrough = minimumSeq
        blocked ??= 'outOfDate'
        ready = false
        snapshot = undefined
        return publish({ status: blocked })
      }
      if (message.type === 'hello') {
        if (clientId) return invalid()
        clientId = message.clientId
        if (runId !== message.runId) resetCapture(0)
        runId = message.runId
        accountOffered = offersAccountData(message.serverVersion)
        if (!managed && onAccountData && accountOffered)
          socket.send?.(
            JSON.stringify({
              protocolVersion: 1,
              type: 'account_data_request',
              runId,
            })
          )
        return
      }
      if (!clientId || message.runId !== runId) return invalid()
      if (message.type === 'lease') {
        disconnected = false
        delay = initialDelay
        active = message.role === 'active'
        if (
          active &&
          (message.activeClientId !== clientId ||
            message.activeOrigin !== origin)
        )
          return invalid()
        snapshot = undefined
        ready = false
        resyncing = false
        if (!active)
          publish({ status: 'standby', activeOrigin: message.activeOrigin })
        else publish({ status: blocked ?? 'waitingForInventory' })
        return
      }
      if (message.captureSession < session) return
      if (message.captureSession > session) {
        resetCapture(message.captureSession)
        snapshot = undefined
        ready = false
        resyncing = false
        if (active && message.type !== 'status')
          publish({ status: 'waitingForInventory' })
      }
      // Standalone Fetcher can send this before the gear. Managed replies
      // are only valid for a current, verified inventory.
      if (message.type === 'account_data') return receiveAccountData(message)
      // Only the scripted Run needs a new login after every gap. An
      // unverifiable identity always does.
      if (blocked === 'unverifiable' || (blocked && managed && !realCapture))
        return
      if (message.type === 'status') return updateStatus(message)
      receiveInventory(message)
    }

    function updateStatus(message: CaptureStatus) {
      if (message.state === 'out_of_date') {
        if (realCapture) {
          captureIssue = { reason: message.reason, message: message.message }
          accountData = undefined
        }
        blocked =
          message.account?.status === 'unverifiable'
            ? 'unverifiable'
            : 'outOfDate'
        staleThrough = Math.max(
          minimumSeq,
          staleThrough,
          message.latestSeq ?? 0
        )
      }
      if (message.state === 'unverifiable_account') blocked = 'unverifiable'
      if ('account' in message && message.account?.status === 'verified') {
        if (accountId && accountId !== message.account.id) return invalid()
        accountId = message.account.id
      }
      if (message.state === 'ready') {
        if (
          blocked &&
          (!active ||
            message.latestSeq <= staleThrough ||
            message.latestSeq < minimumSeq)
        )
          return
        ready = true
        minimumSeq = Math.max(minimumSeq, message.latestSeq)
        if (snapshot && snapshot.seq >= minimumSeq) return
      } else {
        snapshot = undefined
        ready = false
      }
      if (!active) return
      if (blocked === 'outOfDate' && captureIssue)
        return publish({ status: blocked, captureIssue })
      publish({
        status:
          blocked ??
          (message.state === 'waiting_for_login'
            ? 'waitingForLogin'
            : 'waitingForInventory'),
      })
    }

    function receiveAccountData({ account, data }: LiveAccountData) {
      if (!active) return
      if (
        managed &&
        (!accountOffered ||
          blocked ||
          !ready ||
          !snapshot ||
          snapshot.seq < minimumSeq)
      )
        return
      accountId ??= account.id
      if (account.id !== accountId) return invalid()
      accountData = { accountId, data: { ...accountData?.data, ...data } }
      onAccountData?.({ accountId, data }, latestAccount)
    }

    function receiveInventory(message: LiveSnapshot | LiveDelta) {
      if (!active || !ready || message.seq < minimumSeq) return
      // Fetcher can rebuild in this login. Keep the warning until
      // the active lease supplies exactly the newer snapshot it announced.
      if (
        blocked &&
        (message.type !== 'snapshot' || message.seq !== minimumSeq)
      )
        return
      if (message.account.id !== accountId) return invalid()
      if (snapshot && message.seq <= snapshot.seq) return
      // A missed update sets a floor even if the socket drops before resync.
      minimumSeq = message.seq
      if (message.type === 'snapshot') {
        resyncing = false
        snapshot = trackInventory(message)
        blocked = undefined
        captureIssue = undefined
        publish({ status: 'reviewRequired', snapshot: message })
      } else if (resyncing) return
      else if (snapshot && message.baseSeq === snapshot.seq) {
        if (!snapshot.advance(message)) return invalid()
        const { current } = snapshot
        const latest = (): LiveImportState => ({
          status: 'reviewRequired',
          ...current(),
        })
        if (!onDelta?.(message, latest)) publish(latest())
      } else {
        resyncing = true
        if (managed) {
          retire()
          socket.close()
          return retry(true)
        }
        socket.send?.(
          JSON.stringify({
            protocolVersion: 1,
            type: 'resync_request',
            runId: message.runId,
            captureSession: message.captureSession,
            lastAppliedSeq: snapshot?.seq ?? 0,
            reason: 'sequence_gap',
          })
        )
        publish({ status: 'resyncing' })
      }
    }
  }
  connect()
  return () => {
    clearInventoryWait()
    stopRetry()
    const socket = current
    retire()
    socket?.close(1000)
  }
}
