import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import { clearPreviews } from './preview'
import { query } from './query'

const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, '0')
  ).join('')

function bytes(key: string) {
  if (typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key)) throw new Error()
  return Uint8Array.from(key.match(/../g)!, (part) => Number.parseInt(part, 16))
}

async function authenticate(
  secret: string,
  client: string,
  server: string,
  proof: string
) {
  bytes(server)
  const key = await crypto.subtle.importKey(
    'raw',
    bytes(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  )
  const payload = (role: string) =>
    new TextEncoder().encode(
      ['zenless-v1', role, location.origin, client, server].join('|')
    )
  if (
    !(await crypto.subtle.verify('HMAC', key, bytes(proof), payload('server')))
  )
    throw new Error()
  const sign = async (role: string) =>
    hex(await crypto.subtle.sign('HMAC', key, payload(role)))
  return { proof: await sign('browser'), paired: await sign('paired') }
}

// A socket belongs to exactly one database instance. React tears it down on
// replacement, dropping any calculations still in flight on the previous slot.
export function bridge(
  database: ZzzDatabase,
  secret: string,
  pair: boolean,
  remember: (key?: string) => void
) {
  let socket: WebSocket
  let retry: ReturnType<typeof setTimeout>
  let delay = 1000
  let stopped = false

  function connect() {
    if (stopped || !database.isActive()) return
    const ws = new WebSocket('ws://127.0.0.1:47328/companion/v1')
    socket = ws
    const nonce = hex(crypto.getRandomValues(new Uint8Array(32)).buffer)
    let stage: 'challenge' | 'verifying' | 'accepted' | 'ready' = 'challenge'
    let paired: string
    const requests = new Map<string, AbortController>()
    ws.onopen = () => ws.send(JSON.stringify({ nonce, pair }))
    ws.onmessage = async (event) => {
      if (stopped || ws !== socket || !database.isActive()) return ws.close()
      try {
        if (typeof event.data !== 'string' || event.data.length > 65536)
          throw new Error()
        const message = JSON.parse(event.data)
        if (stage === 'challenge') {
          stage = 'verifying'
          const auth = await authenticate(
            secret,
            nonce,
            message.nonce,
            message.proof
          )
          paired = auth.paired
          stage = 'accepted'
          ws.send(JSON.stringify({ proof: auth.proof }))
          return
        }
        if (stage === 'accepted' && message.ready === true) {
          if (pair) {
            remember(paired)
            secret = paired
            pair = false
          }
          stage = 'ready'
          delay = 1000
          return
        }
        if (stage !== 'ready' || typeof message.id !== 'string')
          throw new Error()
        const id = message.id
        if (message.cancel === true) {
          requests.get(id)?.abort()
          return
        }
        const controller = new AbortController()
        requests.set(id, controller)
        const send = (payload: string) => {
          if (controller.signal.aborted) return
          if (
            !stopped &&
            ws.readyState === WebSocket.OPEN &&
            database.isActive()
          )
            ws.send(payload)
          else ws.close()
        }
        try {
          const result = await query(
            database,
            message.tool,
            message.args,
            controller.signal
          )
          const payload = JSON.stringify({ id, result })
          if (new TextEncoder().encode(payload).length > 1_900_000)
            throw new Error('Result too large. Request fewer records.')
          send(payload)
        } catch (error) {
          send(
            JSON.stringify({
              id,
              error:
                error instanceof Error ? error.message : 'Calculation failed.',
            })
          )
        } finally {
          requests.delete(id)
        }
      } catch {
        ws.close(4003, 'Authentication or protocol error')
      }
    }
    ws.onclose = ({ code }) => {
      if (stage === 'ready') clearPreviews()
      for (const controller of requests.values()) controller.abort()
      if (stopped) return
      if (code === 4003) {
        remember()
        return
      }
      retry = setTimeout(connect, delay)
      delay = Math.min(delay * 2, 15000)
    }
  }
  connect()
  return () => {
    stopped = true
    clearTimeout(retry)
    socket?.close()
  }
}
