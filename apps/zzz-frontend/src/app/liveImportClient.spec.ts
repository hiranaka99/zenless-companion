import initial from '@zenless-companion/zzz/db/liveImport/examples/01-initial-connection.json'
import late from '@zenless-companion/zzz/db/liveImport/examples/02-late-connection.json'
import swap from '@zenless-companion/zzz/db/liveImport/examples/03-equipment-swap-and-unequip.json'
import upgrade from '@zenless-companion/zzz/db/liveImport/examples/04-upgrade-and-progression.json'
import removal from '@zenless-companion/zzz/db/liveImport/examples/05-confirmed-removal.json'
import gap from '@zenless-companion/zzz/db/liveImport/examples/06-interrupted-capture-and-resync.json'
import change from '@zenless-companion/zzz/db/liveImport/examples/07-new-login-and-account-switch.json'
import tabs from '@zenless-companion/zzz/db/liveImport/examples/08-competing-tabs-and-handover.json'
import invalid from '@zenless-companion/zzz/db/liveImport/examples/09-invalid-messages.json'
import account from '@zenless-companion/zzz/db/liveImport/examples/10-account-data.json'
import {
  connectLiveImport,
  type LiveImportConnection,
  type LiveImportState,
  type ReceivedAccountData,
} from '@zenless-companion/zzz/db-ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  Fetcher,
  login,
  serverMessages,
  stubFetcher,
} from './liveImportFetcher'

beforeEach(stubFetcher)

const managedOrigin = 'https://synthetic.invalid'
const managed = {
  origin: managedOrigin,
  open() {
    const stream: LiveImportConnection = new Fetcher('managed')
    stream.send = undefined
    return stream
  },
}
const managedLogin = [
  {
    ...initial.steps[0].message,
    serverVersion: '0.3.0+account-data.synthetic-pulls',
  },
  { ...initial.steps[1].message, activeOrigin: managedOrigin },
  ...login.slice(2),
]

it('requires the selected transport’s exact lease even in the packaged window', () => {
  vi.stubGlobal('origin', 'https://tauri.localhost')
  for (const activeOrigin of [
    window.origin,
    managedOrigin + '/',
    managedOrigin,
  ]) {
    let state: LiveImportState = { status: 'off' }
    const stop = connectLiveImport(managed, (next) => {
      state = next
    })
    Fetcher.sockets
      .at(-1)!
      .emit(
        login[0],
        { ...initial.steps[1].message, activeOrigin },
        ...login.slice(2)
      )
    expect(state.status).toBe(
      activeOrigin === managedOrigin ? 'reviewRequired' : 'invalidMessage'
    )
    stop()
  }
  expect(Fetcher.sockets.map((s) => s.url)).toEqual([
    'managed',
    'managed',
    'managed',
  ])
})

it.each(['https://managed.invalid', managedOrigin])(
  'checks the lease label of a real capture before accepting gear from %s',
  (activeOrigin) => {
    const origin = 'https://managed.invalid'
    const states: LiveImportState[] = []
    const received: ReceivedAccountData[] = []
    const stop = connectLiveImport(
      { ...managed, origin, realCapture: true },
      (state) => states.push(state),
      undefined,
      (data) => received.push(data)
    )
    const socket = Fetcher.sockets.at(-1)!
    socket.emit(
      { ...initial.steps[0].message, serverVersion: '0.5.0+account-data' },
      { ...initial.steps[1].message, activeOrigin },
      ...login.slice(2),
      { ...account.steps[4].message, runId: initial.steps[0].message.runId }
    )
    expect(states.at(-1)?.status).toBe(
      activeOrigin === origin ? 'reviewRequired' : 'invalidMessage'
    )
    expect(received).toHaveLength(activeOrigin === origin ? 1 : 0)
    expect(socket.sent).toEqual([])
    stop()
  }
)

function connect(origin = 'http://localhost:4200') {
  let state: LiveImportState
  const index = Fetcher.sockets.length
  const received: ReceivedAccountData[] = []
  let catchUp: () => ReceivedAccountData | undefined
  const stop = connectLiveImport(
    origin,
    (next) => {
      state = next
    },
    undefined,
    (data, current) => {
      received.push(data)
      catchUp = current
    }
  )
  return {
    state: () => state,
    stop,
    socket: () => Fetcher.sockets[index],
    received,
    latestAccount: () => catchUp(),
  }
}

function startRealLogin() {
  vi.useFakeTimers()
  const states: LiveImportState[] = []
  const stop = connectLiveImport({ ...managed, realCapture: true }, (state) =>
    states.push(state)
  )
  const stream = Fetcher.sockets[0]
  stream.emit(...managedLogin.slice(0, -2))
  return { stream, states, stop }
}

it('never prompts during a normal Game sync login', () => {
  const { stream, states, stop } = startRealLogin()
  vi.advanceTimersByTime(1000)
  stream.emit(...login.slice(-2))
  vi.advanceTimersByTime(30_000)
  expect(states.map((state) => state.status)).not.toContain('inventoryDelayed')
  expect(states.at(-1)?.status).toBe('reviewRequired')
  stop()
})

it('times each login once and accepts inventory even after the hint', () => {
  const { stream, states, stop } = startRealLogin()
  const capturing = initial.steps[5].message
  const status = () => states.at(-1)?.status
  vi.advanceTimersByTime(10_000)
  stream.emit(capturing)
  vi.advanceTimersByTime(4999)
  expect(status()).toBe('waitingForInventory')
  vi.advanceTimersByTime(1)
  stream.emit(capturing)
  expect(status()).toBe('inventoryDelayed')
  stream.emit({ ...capturing, captureSession: 2 })
  expect(status()).toBe('waitingForInventory')
  vi.advanceTimersByTime(15_000)
  expect(status()).toBe('inventoryDelayed')
  for (const step of initial.steps.slice(-2))
    stream.emit({ ...step.message, captureSession: 2 })
  expect(status()).toBe('reviewRequired')
  stop()
})

it('cancels the hint on a status change or when sync stops', () => {
  const { stream, states, stop } = startRealLogin()
  stream.emit(stale)
  vi.advanceTimersByTime(15_000)
  expect(states.at(-1)?.status).toBe('outOfDate')
  stream.emit({ ...initial.steps[5].message, captureSession: 2 })
  stop()
  vi.advanceTimersByTime(15_000)
  expect(states.at(-1)?.status).toBe('waitingForInventory')
})

it('waits for complete verified inventory before offering review', () => {
  const { socket, state } = connect()
  expect(socket().url).toBe('ws://127.0.0.1:23314/ws')
  expect(state().status).toBe('connecting')
  socket().emit(...login.slice(0, 3))
  expect(state().status).toBe('waitingForLogin')
  socket().emit(...login.slice(3, -1))
  expect(state()).toEqual({ status: 'waitingForInventory' })
  socket().emit(login.at(-1))
  expect(state()).toEqual({ status: 'reviewRequired', snapshot: login.at(-1) })
})

it.each(invalid.cases.filter((c) => c.direction === 'server_to_client'))(
  'rejects $name before delivery',
  ({ message }) => {
    const { socket, state } = connect()
    socket().emit(...login.slice(0, -1), {
      ...message,
      runId: initial.steps[0].message.runId,
    })
    expect(state()).toEqual({ status: 'invalidMessage' })
    expect(socket().closed).toBe(4001)
  }
)

it('publishes immutable snapshots and reuses untouched rows across deltas', () => {
  const { socket, state } = connect()
  socket().emit(...login)
  const initial = state().snapshot!
  expect(Object.isFrozen(initial.discs[0].substats[0])).toBe(true)
  socket().emit(...serverMessages(swap))
  const folded = state().snapshot!
  expect(folded.discs[3]).toBe(initial.discs[3])
  expect(Object.isFrozen(folded.discs[0])).toBe(true)
  expect(Object.isFrozen(folded.discs)).toBe(true)
  expect(Object.isFrozen(folded)).toBe(true)
})

it('folds equipment swaps, upgrades and removals atomically by ID, ignoring duplicates', () => {
  const { socket, state } = connect()
  socket().emit(...login, ...serverMessages(swap))
  expect(state().snapshot?.discs.map((d) => d.location)).toEqual([
    'Anby',
    'Nekomata',
    '',
    '',
  ])
  expect(state().snapshot?.wengines.map((w) => w.location)).toEqual([
    '',
    'Nekomata',
    '',
    '',
  ])
  socket().emit(...serverMessages(upgrade))
  const upgraded = state().snapshot!
  expect(upgraded.agents[1]).toMatchObject({ level: 60, promotion: 5 })
  expect(upgraded.agents[1]).not.toHaveProperty('potential')
  expect(upgraded.wengines[1]).toMatchObject({ level: 60, phase: 3 })
  expect(upgraded.discs[3].level).toBe(15)
  socket().emit(
    ...serverMessages(swap),
    ...serverMessages(upgrade),
    login.at(-1)
  )
  expect(state().snapshot).toBe(upgraded)
  socket().emit(...serverMessages(removal))
  expect(state().snapshot?.discs.map((d) => d.id)).toEqual([
    'disc:100',
    'disc:101',
  ])
  expect(state().snapshot?.wengines.map((w) => w.id)).toEqual([
    'wengine:55',
    'wengine:56',
    'wengine:57',
  ])
})

const [missed, request, fresh, stale, , unavailable] = gap.steps.map(
  (s) => s.message
)

it('resubscribes a receive-only stream on a gap without trusting late or stale inventory', () => {
  vi.useFakeTimers()
  const states: LiveImportState[] = []
  const stop = connectLiveImport(managed, (state) => states.push(state))
  const first = Fetcher.sockets[0]
  first.emit(...managedLogin, missed, fresh)
  expect(states.at(-1)).toEqual({ status: 'resyncing' })
  vi.advanceTimersToNextTimer()
  const replacement = Fetcher.sockets[1]
  replacement.emit(...managedLogin)
  expect(states.at(-1)?.snapshot).toBeUndefined()
  replacement.emit(fresh)
  expect(states.at(-1)?.snapshot?.seq).toBe(3)
  stop()
  replacement.emit(...serverMessages(change))
  expect(states.at(-1)?.snapshot?.seq).toBe(3)
})

it('accepts managed Account data only after an advertised, verified inventory', () => {
  const frame = {
    ...account.steps[4].message,
    runId: initial.steps[0].message.runId,
  }
  const received: ReceivedAccountData[] = []
  for (const frames of [
    [login[0], ...managedLogin.slice(1)],
    managedLogin.slice(0, -1),
    [...managedLogin, stale],
    managedLogin,
  ]) {
    const stop = connectLiveImport(
      managed,
      () => {},
      undefined,
      (data) => received.push(data)
    )
    Fetcher.sockets.at(-1)!.emit(...frames, frame)
    stop()
  }
  expect(received.map((data) => data.accountId)).toEqual(['America:10000001'])
})

it('retires the managed review and cached Account data when the worker fails', () => {
  vi.useFakeTimers()
  const states: LiveImportState[] = []
  let latest: () => ReceivedAccountData | undefined = () => undefined
  const stop = connectLiveImport(
    managed,
    (state) => states.push(state),
    undefined,
    (_, current) => {
      latest = current
    }
  )
  try {
    const stream = Fetcher.sockets[0]
    stream.emit(...managedLogin, {
      ...account.steps[4].message,
      runId: initial.steps[0].message.runId,
    })
    expect(latest()?.accountId).toBe('America:10000001')
    stream.onclose?.({ code: 1006 })
    stream.emit(...managedLogin)
    expect(states.at(-1)).toEqual({ status: 'disconnected' })
    expect(latest()).toBeUndefined()
  } finally {
    stop()
  }
})

it('requests one full resync after a gap, ignoring intervening deltas and old snapshots', () => {
  const { socket, state } = connect()
  socket().emit(...login, missed, missed, ...serverMessages(swap), login.at(-1))
  expect(socket().sent).toEqual([request])
  expect(state()).toEqual({ status: 'resyncing' })
  socket().emit(fresh)
  expect(state()).toEqual({ status: 'reviewRequired', snapshot: fresh })
})

const changed = serverMessages(change)

it('recovers standalone inventory only on a newer ready and matching full snapshot in the same login', () => {
  const { socket, state } = connect()
  const ready = { ...initial.steps.at(-2)!.message, latestSeq: 4 }
  const recovered = { ...fresh, seq: 4 }
  socket().emit(
    ...login,
    stale,
    unavailable,
    recovered,
    { ...ready, latestSeq: 3 },
    fresh,
    recovered
  )
  expect(state()).toEqual({ status: 'outOfDate' })
  socket().emit(
    ready,
    fresh,
    { ...missed, baseSeq: 3, seq: 4 },
    { ...fresh, seq: 5 }
  )
  expect(state()).toEqual({ status: 'outOfDate' })
  expect(socket().sent).toEqual([])
  socket().emit(recovered)
  expect(state()).toEqual({ status: 'reviewRequired', snapshot: recovered })
})

function realCaptureGap() {
  const origin = 'https://managed.invalid'
  const states: LiveImportState[] = []
  const stop = connectLiveImport(
    { ...managed, origin, realCapture: true },
    (state) => states.push(state)
  )
  const stream = Fetcher.sockets[0]
  stream.emit(
    { ...initial.steps[0].message, serverVersion: '0.5.0+account-data' },
    { ...initial.steps[1].message, activeOrigin: origin },
    { ...stale, reason: 'incomplete_initial_inventory', latestSeq: undefined }
  )
  expect(states.at(-1)?.status).toBe('outOfDate')
  return { stream, states, stop }
}

it('recovers real Game sync after a gap before the first inventory', () => {
  const { stream, states, stop } = realCaptureGap()
  stream.emit(...login.slice(-2))
  expect(states.at(-1)?.status).toBe('reviewRequired')
  stop()
})

it('recovers real Game sync on a new login and ignores the earlier login', () => {
  const { stream, states, stop } = realCaptureGap()
  stream.emit(...changed, ...login.slice(-2))
  expect(states.at(-1)?.snapshot?.captureSession).toBe(2)
  stop()
})

it('keeps real Game sync paused without a matching complete inventory', () => {
  const { stream, states, stop } = realCaptureGap()
  stream.emit(login.at(-1), login.at(-2), missed, fresh)
  expect(states.at(-1)?.status).toBe('outOfDate')
  expect(states.at(-1)?.snapshot).toBeUndefined()
  stream.emit(stale, ...login.slice(-2))
  expect(states.at(-1)?.status).toBe('outOfDate')
  stream.emit(
    { ...initial.steps.at(-2)!.message, latestSeq: 4 },
    { ...fresh, seq: 4 }
  )
  expect(states.at(-1)?.snapshot?.seq).toBe(4)
  expect(states.at(-1)?.captureIssue).toBeUndefined()
  stop()
})

it('does not recover real Game sync with inventory from a different account', () => {
  const { stream, states, stop } = realCaptureGap()
  stream.emit(login.at(-2), {
    ...initial.steps.at(-1)!.message,
    account: change.steps[0].message.account,
  })
  expect(states.at(-1)?.status).toBe('invalidMessage')
  stop()
})

it('requires a new login after an unverifiable real capture', () => {
  const { stream, states, stop } = realCaptureGap()
  stream.emit(
    {
      ...initial.steps.at(-3)!.message,
      state: 'unverifiable_account',
      account: {
        status: 'unverifiable',
        reason: 'missing_account_uid',
        message: 'Missing UID',
      },
    },
    ...login.slice(-2)
  )
  expect(states.at(-1)?.status).toBe('unverifiable')
  stop()
})

it('requires a new login for synthetic gaps and unverifiable captures', () => {
  const ready = { ...initial.steps.at(-2)!.message, latestSeq: 4 }
  const snapshot = { ...fresh, seq: 4 }
  const states: LiveImportState[] = []
  const stop = connectLiveImport(managed, (state) => states.push(state))
  Fetcher.sockets[0].emit(...managedLogin, stale, ready, snapshot)
  expect(states.at(-1)).toEqual({ status: 'outOfDate' })
  stop()
  const { socket, state } = connect()
  socket().emit(
    ...login,
    stale,
    ready,
    {
      ...initial.steps.at(-3)!.message,
      state: 'unverifiable_account',
      account: {
        status: 'unverifiable',
        reason: 'missing_account_uid',
        message: 'Missing UID',
      },
    },
    ready,
    snapshot
  )
  expect(state()).toEqual({ status: 'unverifiable' })
})

it('rejects a recovery snapshot for a different account', () => {
  const { socket, state } = connect()
  socket().emit(
    ...login,
    stale,
    { ...initial.steps.at(-2)!.message, latestSeq: 4 },
    { ...fresh, seq: 4, account: change.steps[0].message.account }
  )
  expect(state()).toEqual({ status: 'invalidMessage' })
})

it('cannot roll back a recovery announcement or reuse it on a later lease', () => {
  const { socket, state } = connect()
  const ready = { ...initial.steps.at(-2)!.message, latestSeq: 5 }
  const snapshot = { ...fresh, seq: 5 }
  socket().emit(
    ...login,
    stale,
    ready,
    { ...ready, latestSeq: 4 },
    { ...fresh, seq: 4 }
  )
  expect(state()).toEqual({ status: 'outOfDate' })
  socket().emit(login[1], snapshot)
  expect(state()).toEqual({ status: 'outOfDate' })
  socket().emit(ready, snapshot)
  expect(state().snapshot?.seq).toBe(5)
})

it('rejects stale readiness and delayed messages from the old session', () => {
  const { socket, state } = connect()
  socket().emit(...login, stale, unavailable, ...login.slice(-2), fresh)
  expect(state()).toEqual({ status: 'outOfDate' })
  socket().emit(...changed.slice(0, 2), fresh)
  expect(state()).toEqual({ status: 'waitingForInventory' })
  socket().emit(...changed.slice(2), stale, fresh, missed)
  expect(state().snapshot).toMatchObject({
    captureSession: 2,
    seq: 2,
    account: { id: 'Europe:20000002' },
  })
})

it('discards standby inventory and requires a fresh snapshot after promotion across sites', () => {
  const first = connect()
  const second = connect('http://localhost:4300')
  const messages = tabs.steps.map((s) => s.message)
  first.socket().emit(...messages.slice(0, 4))
  expect(first.state().snapshot?.seq).toBe(1)
  second
    .socket()
    .emit(...messages.slice(4, 7), messages[9], messages[3], messages[7])
  expect(second.state()).toEqual({
    status: 'standby',
    activeOrigin: 'http://localhost:4200',
  })
  expect(second.socket().sent).toEqual([])
  first.socket().emit(messages[7], messages[11], messages[15])
  expect(first.state()).toEqual({
    status: 'standby',
    activeOrigin: 'http://localhost:4300',
  })
  second.socket().emit(messages[12])
  expect(second.state()).toEqual({ status: 'waitingForInventory' })
  second.socket().emit(...messages.slice(13))
  expect(second.state().snapshot?.seq).toBe(3)
})

it('requires a ready status and the announced account, run and sequence for a late connection', () => {
  const { socket, state } = connect('http://localhost:4300')
  const [hello, lease, ready, snapshot, delta] = late.steps.map(
    (s) => s.message
  )
  socket().emit(hello, lease, snapshot)
  expect(state().snapshot).toBeUndefined()
  socket().emit(ready, { ...snapshot, seq: 2 })
  expect(state().snapshot).toBeUndefined()
  socket().emit(snapshot, delta)
  expect(state().snapshot?.seq).toBe(4)
  socket().emit({
    ...delta,
    baseSeq: 4,
    seq: 5,
    account: change.steps[0].message.account,
  })
  expect(state()).toEqual({ status: 'invalidMessage' })
  const other = connect('http://localhost:4300')
  other.socket().emit(hello, lease, ready, { ...snapshot, runId: 'other' })
  expect(other.state()).toEqual({ status: 'invalidMessage' })
})

it('backs off quietly, pauses hidden retries and reconnects promptly on return or focus', () => {
  vi.useFakeTimers()
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const statuses: string[] = []
  const stop = connectLiveImport('http://localhost:4200', ({ status }) =>
    statuses.push(status)
  )
  const fail = () => Fetcher.sockets.at(-1)!.onclose?.({ code: 1006 })
  try {
    for (const delay of [3000, 6000, 12000, 24000, 48000, 60000, 60000]) {
      const count = Fetcher.sockets.length
      fail()
      vi.advanceTimersByTime(delay - 1)
      expect(Fetcher.sockets).toHaveLength(count)
      vi.advanceTimersByTime(1)
      expect(Fetcher.sockets).toHaveLength(count + 1)
    }
    expect(statuses).toEqual(['connecting', 'disconnected'])
    fail()
    hidden.mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('focus'))
    vi.advanceTimersByTime(120000)
    expect(Fetcher.sockets).toHaveLength(8)
    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(Fetcher.sockets).toHaveLength(9)
    fail()
    vi.advanceTimersByTime(3000)
    expect(Fetcher.sockets).toHaveLength(10)
    fail()
    window.dispatchEvent(new Event('focus'))
    expect(Fetcher.sockets).toHaveLength(11)
    Fetcher.sockets.at(-1)!.emit(...login)
    expect(statuses.at(-1)).toBe('reviewRequired')
    fail()
  } finally {
    stop()
    hidden.mockRestore()
  }
  window.dispatchEvent(new Event('focus'))
  vi.runAllTimers()
  expect(Fetcher.sockets).toHaveLength(11)
})

it('retries through startup and reconnects without reviving an obsolete login or old socket', () => {
  vi.useFakeTimers()
  const { socket, state, stop } = connect()
  socket().onclose?.({ code: 1006 })
  expect(state()).toEqual({ status: 'disconnected' })
  vi.advanceTimersToNextTimer()
  const next = Fetcher.sockets[1]
  next.emit(...login, ...changed.slice(0, 3))
  expect(state().snapshot?.seq).toBe(1)
  next.onclose?.({ code: 1001 })
  expect(state().snapshot).toBeUndefined()
  vi.advanceTimersToNextTimer()
  const reconnected = Fetcher.sockets[2]
  reconnected.emit(...login)
  next.emit(changed[2])
  expect(state().snapshot).toBeUndefined()
  reconnected.emit(...changed)
  expect(state().snapshot?.seq).toBe(2)
  stop()
  expect(reconnected.closed).toBe(1000)
  reconnected.onclose?.({ code: 1000 })
  vi.runAllTimers()
  expect(Fetcher.sockets.length).toBe(3)
})

it.each([
  ['{', 'invalidMessage', 4001],
  [new Blob(), 'invalidMessage', 1003],
  ['{"protocolVersion":2,"type":"pong"}', 'incompatible', 4000],
  ['{"protocolVersion":1,"type":"pong","extra":true}', 'invalidMessage', 4001],
] as const)(
  'rejects invalid frames and ignores subsequent data (%s)',
  (data, status, code) => {
    const { socket, state } = connect()
    socket().onmessage?.({ data })
    socket().emit(...login)
    expect(state()).toEqual({ status })
    expect(socket().closed).toBe(code)
  }
)

it('retains the login requirement after reconnect until a new capture, even if the old one reports ready', () => {
  vi.useFakeTimers()
  const { socket, state } = connect()
  socket().emit(...login, stale)
  socket().onclose?.({ code: 1006 })
  vi.advanceTimersToNextTimer()
  const reconnected = Fetcher.sockets[1]
  reconnected.emit(...login)
  expect(state()).toEqual({ status: 'outOfDate' })
  reconnected.emit(
    {
      ...change.steps[0].message,
      state: 'unverifiable_account',
      account: {
        status: 'unverifiable',
        reason: 'missing_account_uid',
        message: 'Missing UID',
      },
    },
    ...changed
  )
  expect(state()).toEqual({ status: 'unverifiable' })
})

it('withdraws active data on Fetcher errors and explains incompatible versions', () => {
  const { socket, state } = connect()
  socket().emit(...login, unavailable)
  expect(state()).toEqual({ status: 'outOfDate' })
  socket().emit({
    ...unavailable,
    code: 'incompatible_version',
    fatal: true,
    closeCode: 4000,
  })
  expect(state()).toEqual({ status: 'incompatible' })
  const other = connect()
  other.socket().onclose?.({ code: 4000 })
  expect(other.state()).toEqual({ status: 'incompatible' })
})

it('keeps the gap sequence floor through reconnect, but accepts a new run at sequence one', () => {
  vi.useFakeTimers()
  const { socket, state } = connect()
  socket().emit(...login, missed)
  socket().onclose?.({ code: 1006 })
  vi.advanceTimersToNextTimer()
  const reconnected = Fetcher.sockets[1]
  reconnected.emit(...login)
  expect(state().snapshot).toBeUndefined()
  reconnected.emit(fresh)
  expect(state().snapshot?.seq).toBe(3)
  reconnected.onclose?.({ code: 1001 })
  vi.advanceTimersToNextTimer()
  Fetcher.sockets[2].emit(...serverMessages(tabs).slice(0, 4))
  expect(state().snapshot?.seq).toBe(1)
})

it('rejects a changed identity within the same login, including during initial capture', () => {
  const { socket, state } = connect()
  socket().emit(
    ...login.slice(0, -2),
    { ...change.steps[1].message, captureSession: 1 },
    { ...change.steps[2].message, captureSession: 1 }
  )
  expect(state()).toEqual({ status: 'invalidMessage' })
})

it('recovers when the browser initially refuses to open a socket', () => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'WebSocket',
    class {
      constructor() {
        throw new Error('Unavailable')
      }
    }
  )
  const states: LiveImportState[] = []
  const stop = connectLiveImport('http://localhost:4200', (state) =>
    states.push(state)
  )
  expect(states.at(-1)).toEqual({ status: 'disconnected' })
  vi.stubGlobal('WebSocket', Fetcher)
  vi.advanceTimersToNextTimer()
  Fetcher.sockets[0].emit(...login)
  expect(states.at(-1)?.status).toBe('reviewRequired')
  stop()
})

it.each([
  { activeOrigin: 'http://localhost:4300' },
  { activeOrigin: 'http://localhost:4200/' },
  { activeClientId: 'someone-else' },
])('rejects a misdirected active lease %o', (override) => {
  const { socket, state } = connect()
  socket().emit(
    login[0],
    { ...initial.steps[1].message, ...override },
    ...login.slice(2)
  )
  expect(state()).toEqual({ status: 'invalidMessage' })
})

describe('account data', () => {
  const [hello, request, lease, status, full, update] = account.steps.map(
    (step) => step.message
  )
  const otherAccount = change.steps[1].message.account

  it('asks for it only if ZZZ-Fetcher offers it, on each connection', () => {
    vi.useFakeTimers()
    const { socket, stop } = connect()
    socket().emit(...login)
    expect(socket().sent).toEqual([])
    socket().onclose?.({ code: 1001 })
    vi.advanceTimersByTime(3000)
    Fetcher.sockets[1].emit(hello)
    expect(Fetcher.sockets[1].sent).toEqual([request])
    stop()
  })

  it('delivers just the update and keeps omitted parts available for a late link', () => {
    const { socket, state, received, latestAccount } = connect()
    socket().emit(hello, lease, status, full, update)
    expect(state()).toEqual({ status: 'waitingForInventory' })
    expect(received).toHaveLength(2)
    expect(received[1].data).toEqual(update.data)
    expect(latestAccount()).toEqual({
      accountId: 'America:10000001',
      data: {
        ...full.data,
        ...update.data,
      },
    })
    socket().emit({ ...status, captureSession: 2 })
    expect(latestAccount()).toBeUndefined()
  })

  it('starts over with a new login and ignores the old one', () => {
    const { socket, received } = connect()
    const next = { captureSession: 2, account: otherAccount }
    socket().emit(hello, lease, status, full)
    socket().emit({ ...status, ...next }, full, { ...update, ...next })
    expect(received).toHaveLength(2)
    expect(received[1]).toEqual({
      accountId: 'Europe:20000002',
      data: update.data,
    })
  })

  it('stops at data of another account, but never at unreadable parts', () => {
    const { socket, state, received } = connect()
    socket().emit(hello, lease, status, {
      ...update,
      data: { version: 2, items: 'later' },
    })
    expect(received).toHaveLength(1)
    expect(socket().closed).toBeUndefined()
    socket().emit({ ...full, account: otherAccount })
    expect(received).toHaveLength(1)
    expect(state()).toEqual({ status: 'invalidMessage' })
  })
})
