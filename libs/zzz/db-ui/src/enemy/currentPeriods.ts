// The enemies of the endgame modes change more often than the app is released.
// So the browser reads the current ones from the host that the data import uses.
// Requests hold nothing about the player, and nothing in an answer is trusted.

import { type EndgameMode, endgameModes } from '@zenless-companion/zzz/db'
import type { EnemyAttribute } from '@zenless-companion/zzz/stats/enemies'

export { type EndgameMode, endgameModes }

const host = 'https://static.nanoka.cc'
/** For all requests together. */
const timeout = 10_000
/** The largest answer had 46 KB in December 2026. */
const maxBytes = 256 * 1024

/** An enemy as the host names it. The app's table may not know its IDs. */
export type FightEnemy = {
  monsterId: number
  variantId: number
  name: string
  portrait?: string
}
export type Fight = {
  name: string
  level: number
  enemies: FightEnemy[]
}
/** Plain text, without the game's markup. */
export type FightBuff = {
  /** Empty for a buff that has none. */
  title: string
  text: string
  /** The names of the fights with it. Empty if every fight has it. */
  fights: string[]
}
/** A fight that the player enters with one squad. */
export type EndgameFight = {
  /** The game's ID of the room. */
  id: string
  /** The boss of Deadly Assault. Rooms of Shiyu Defense only have a number. */
  name: string
  level: number
  enemies: FightEnemy[]
  /** What the game shows. Missing if the host doesn't say. */
  weaknesses?: EnemyAttribute[]
  resistances?: EnemyAttribute[]
}
/** Fights that belong together, such as the two rooms of a frontier. */
export type EndgameStage = {
  id: string
  /** `lastFrontier` is the one with three rooms and scores. */
  kind: 'trial' | 'adversity' | 'frontier' | 'lastFrontier' | 'unknown'
  /** The number of a frontier. */
  number?: number
  fights: EndgameFight[]
}
/** From `begin` to `end`, both included to the second. */
export type Period = {
  /** The game's ID. */
  id: string
  begin: Date
  end: Date
  fights: Fight[]
  buffs: FightBuff[]
  stages: EndgameStage[]
}

/** Whether the period includes this time. */
export const isCurrent = ({ begin, end }: Pick<Period, 'begin' | 'end'>) => {
  const now = Date.now()
  return +begin <= now && now < +end + 1000
}

const gameId = /^\d{1,10}$/
const paths = { deadlyAssault: 'boss', shiyuDefense: 'shiyu' } as const

/**
 * Requests the current period of each mode. A mode's promise rejects if it has
 * none, or if the host can't be reached, is too slow or sends something else.
 */
export function fetchCurrentPeriods(): {
  periods: Record<EndgameMode, Promise<Period>>
  cancel: () => void
} {
  const controller = new AbortController()
  const { signal } = controller
  const timer = setTimeout(() => controller.abort(), timeout)
  const version = getLiveVersion(signal)
  const periods = {
    deadlyAssault: getPeriod(version, 'deadlyAssault', signal),
    shiyuDefense: getPeriod(version, 'shiyuDefense', signal),
  }
  Promise.allSettled(Object.values(periods)).then(() => clearTimeout(timer))
  return {
    periods,
    cancel: () => {
      clearTimeout(timer)
      controller.abort()
    },
  }
}

/** The addresses contain the game version. Other versions here are betas. */
async function getLiveVersion(signal: AbortSignal) {
  const { zzz } = record(await getJson('manifest', signal))
  const { live } = record(zzz)
  // It becomes a part of the next addresses.
  if (typeof live !== 'string' || !/^\d{1,3}(\.\d{1,3}){1,2}$/.test(live))
    throw new Error('Unexpected version')
  return live
}

async function getPeriod(
  version: Promise<string>,
  mode: EndgameMode,
  signal: AbortSignal
): Promise<Period> {
  const base = `zzz/${await version}`
  const path = paths[mode]
  const list = record(await getJson(`${base}/${path}`, signal))
  const [current] = Object.entries(list)
    .flatMap(([id, entry]) => {
      const { begin, end } = isRecord(entry) ? entry : {}
      const dates = { begin: localTime(begin), end: localTime(end) }
      // Some nodes have no dates, since they never change.
      return dates.begin && dates.end
        ? { id, begin: dates.begin, end: dates.end }
        : []
    })
    .filter(isCurrent)
    // Periods may overlap. The latest one replaces what was there before.
    .sort((a, b) => +b.begin - +a.begin)
  if (!current) throw new Error('No current period')
  const { id, begin, end } = current
  if (!gameId.test(id)) throw new Error('Unexpected period')
  const detail = record(await getJson(`${base}/en/${path}/${id}`, signal))
  return { id, begin, end, ...parseFights(detail), stages: parseStages(detail) }
}

/** The lists name no time zone, so the dates are the player's local time. */
function localTime(value: unknown) {
  const match =
    typeof value === 'string' &&
    /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(value)
  if (!match) return undefined
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number)
  const date = new Date(year, month - 1, day, hour, minute, second)
  // 31 November would become 1 December.
  return date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : undefined
}

function parseFights({ modes, zone }: Record<string, unknown>) {
  // Deadly Assault has several modes with fights of their own.
  const zones = (modes === undefined ? [zone] : values(modes).map(zoneOf))
    .flatMap(values)
    .map(record)
    .map((zone) => ({ zone, enemies: enemiesOf(zone) }))
    // The last frontier of Shiyu Defense only groups the rooms that follow it.
    .filter(
      ({ zone, enemies }) =>
        enemies.length || !optionalValues(zone['child']).length
    )
  if (!zones.length) throw new Error('No fights')

  const fights = zones.map(({ zone, enemies }) => {
    const { name, monster_level: level } = zone
    if (!enemies.length) throw new Error('No enemies')
    if (!isInteger(level) || level > 200) throw new Error('Unexpected level')
    return { name: plainText(name), level, enemies }
  })
  const buffs = new Map<string, FightBuff>()
  zones.forEach(({ zone: { layer_buff, selectable_buff } }, i) => {
    // Without a buff the enemies are still right, so this skips what is odd.
    for (const buff of [layer_buff, selectable_buff].flatMap(optionalValues)) {
      const { title, desc } = isRecord(buff) ? buff : {}
      const text = plainText(desc)
      if (!text) continue
      const shownTitle = plainText(title).replace(/^\d+_\w+$/, '')
      const key = `${shownTitle}\n${text}`
      const known = buffs.get(key) ?? { title: shownTitle, text, fights: [] }
      buffs.set(key, known)
      if (!known.fights.includes(fights[i].name))
        known.fights.push(fights[i].name)
    }
  })
  const names = new Set(fights.map(({ name }) => name))
  return {
    fights,
    buffs: [...buffs.values()].map((buff) => ({
      ...buff,
      fights: buff.fights.length === names.size ? [] : buff.fights,
    })),
  }
}

// IDs as in libs/zzz/dm/src/dm/character/consts.ts
const attributeIds: Record<string, EnemyAttribute> = {
  200: 'physical',
  201: 'fire',
  202: 'ice',
  203: 'electric',
  204: 'wind',
  205: 'ether',
}
function attributesOf(value: unknown) {
  if (!isRecord(value)) return undefined
  const attributes = Object.keys(value).map((id) => attributeIds[id])
  // A part of the list would be wrong.
  return attributes.includes(undefined as never) ? undefined : attributes
}

const zoneTypes: Record<string, EndgameStage['kind']> = {
  1001: 'trial',
  1002: 'adversity',
}

function parseStages({ modes, zone }: Record<string, unknown>): EndgameStage[] {
  const fightsOf = (zone: unknown): EndgameFight[] => {
    const { name, monster_level: level, layer_room } = record(zone)
    return Object.entries(record(layer_room)).map(([id, room]) => {
      if (!gameId.test(id)) throw new Error('Unexpected room')
      const { monster_weakness, monster_resistance } = record(room)
      return {
        id,
        name: plainText(name),
        level: level as number,
        enemies: enemiesOf({ layer_room: [room] }),
        weaknesses: attributesOf(monster_weakness),
        resistances: attributesOf(monster_resistance),
      }
    })
  }
  if (modes !== undefined)
    return values(modes).map((mode, i) => {
      const { id, zone_type } = record(mode)
      return {
        id: String(id ?? i),
        kind: zoneTypes[String(zone_type)] ?? 'unknown',
        fights: values(zoneOf(mode)).flatMap(fightsOf),
      }
    })

  const zones = record(zone)
  const childIds = (zone: unknown) =>
    optionalValues(record(zone)['child']).map(String)
  const children = new Set(Object.values(zones).flatMap(childIds))
  return Object.entries(zones).flatMap(([id, zone]): EndgameStage[] => {
    if (children.has(id)) return []
    const { stage_num } = record(zone)
    const rooms = childIds(zone)
    const fights = rooms.length
      ? rooms.flatMap((id) => fightsOf(zones[id]))
      : fightsOf(zone)
    const kind = rooms.length ? 'lastFrontier' : 'frontier'
    return [
      { id, kind, ...(isInteger(stage_num) && { number: stage_num }), fights },
    ]
  })
}

const zoneOf = (mode: unknown) => record(mode)['zone']

function enemiesOf({ layer_room }: Record<string, unknown>): FightEnemy[] {
  return values(layer_room)
    .flatMap((room) => Object.entries(record(record(room)['monster_list'])))
    .map(([variantId, monster]) => {
      const { id, name, image } = record(monster)
      const text = plainText(name)
      if (!gameId.test(variantId) || !isInteger(id) || !text)
        throw new Error('Unexpected enemy')
      return {
        monsterId: id,
        variantId: Number(variantId),
        name: text,
        portrait: monsterPortrait(image),
      }
    })
}

// Nanoka serves the game's BossCard PNGs as WebP. Take only the asset name
// from the rotation, never a URL or directory supplied by the response.
export function monsterPortrait(image: unknown) {
  if (typeof image !== 'string') return undefined
  const file = /(?:^|\/)(Monster[-_][\w-]+|Unknown)\.png$/.exec(image)?.[1]
  return file ? `${host}/assets/zzz/${file}.webp` : undefined
}

/**
 * Without the game's tags for colours, icons and terms. The result is only
 * text: anything left of a tag must not run, so never use it as HTML.
 */
function plainText(value: unknown) {
  if (typeof value !== 'string') return ''
  return (
    value
      // The name of the term is missing in the answer.
      .replace(/<Term:\d+><\/Term>/g, '[…]')
      .replace(/<\/?[a-z][^<>]*>/gi, '')
      .replace(/[^\S\n]+/g, ' ')
      .trim()
  )
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null
const isInteger = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0

function record(value: unknown) {
  if (!isRecord(value)) throw new Error('Unexpected answer')
  return value
}
const values = (value: unknown) => Object.values(record(value))
const optionalValues = (value: unknown) =>
  isRecord(value) ? Object.values(value) : []

function getJson(path: string, signal: AbortSignal) {
  return fetchPublicJson(`${host}/${path}.json`, signal, maxBytes)
}

/** Read a bounded public feed without sending credentials or the page address. */
export async function fetchPublicJson(
  url: string,
  signal: AbortSignal,
  maxBytes: number
): Promise<unknown> {
  const { ok, body } = await fetch(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    signal,
  })
  if (!ok || !body) throw new Error('No answer')
  const reader = body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let text = ''
  // Count what arrives. The length that the host claims may be wrong.
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.byteLength
    if (bytes > maxBytes) {
      reader.cancel().catch(() => {})
      throw new Error('The answer is too large')
    }
    text += decoder.decode(value, { stream: true })
  }
  return JSON.parse(text + decoder.decode())
}
