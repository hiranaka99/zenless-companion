import { zodReadableRows } from '@zenless-companion/common/database'
import {
  allBangbooKeys,
  allCharacterKeys,
  type CharacterKey,
  isCharacterKey,
} from '@zenless-companion/zzz/consts'
import { z } from 'zod'
import type { ZzzDatabase } from '../Database'
import { DataManager } from '../DataManager'

export const maxNamedSquadAgents = 3
export const maxSquadNameLength = 60

export const endgameModes = ['deadlyAssault', 'shiyuDefense'] as const
export type EndgameMode = (typeof endgameModes)[number]

const gameIdSchema = z.string().regex(/^\d{1,10}$/)
const endgameRoomSchema = z.object({
  mode: z.enum(endgameModes),
  /** The game's ID of the period, so that nothing carries over to the next. */
  period: gameIdSchema,
  room: gameIdSchema,
})
/** One fight of an endgame period, which takes one squad. */
export type EndgameRoom = z.infer<typeof endgameRoomSchema>

const namedSquadSchema = z.object({
  /** Empty if the player gave it none. */
  name: z
    .string()
    .catch('')
    .transform((name) => name.trim().slice(0, maxSquadNameLength).trim()),
  agents: z
    .array(z.unknown())
    .catch([])
    .transform((keys): CharacterKey[] =>
      [...new Set(keys.filter(isCharacterKey))].slice(0, maxNamedSquadAgents)
    ),
  bangboo: z.enum(allBangbooKeys).optional().catch(undefined),
  /** Squads are listed from the lowest. Numbers can be missing or equal. */
  order: z.number().int().min(0).max(1e6).catch(0),
  /** The rooms that the squad is planned for. */
  rooms: zodReadableRows(endgameRoomSchema).catch([]),
})

/**
 * A squad that the player put together and named. It is only a plan, so it can
 * have Agents who aren't in the roster. An Agent's settings for Optimize,
 * teammates included, are a `Team`.
 */
export type NamedSquad = z.infer<typeof namedSquadSchema>
export type ICachedNamedSquad = NamedSquad & { id: string }

const characterKeys = new Set<unknown>(allCharacterKeys)
const bangbooKeys = new Set<unknown>(allBangbooKeys)

export const isSameRoom = (a: EndgameRoom, b: EndgameRoom) =>
  a.mode === b.mode && a.period === b.period && a.room === b.room

export class NamedSquadDataManager extends DataManager<
  string,
  'namedSquads',
  ICachedNamedSquad,
  NamedSquad
> {
  constructor(database: ZzzDatabase) {
    super(database, 'namedSquads')
  }
  /** Agents and Bangboo of a newer version must not vanish from a squad. */
  protected override isUnknownStored(value: unknown) {
    const { agents, bangboo } = (value ?? {}) as Record<string, unknown>
    const isUnknown = (key: unknown, known: Set<unknown>) =>
      typeof key === 'string' && !!key.trim() && !known.has(key)
    return (
      Array.isArray(agents) &&
      (agents.some((key) => isUnknown(key, characterKeys)) ||
        isUnknown(bangboo, bangbooKeys))
    )
  }
  override validate(obj: unknown): NamedSquad | undefined {
    const { data } = namedSquadSchema.safeParse(obj)
    if (!data) return undefined
    const { bangboo, ...squad } = data
    return { ...squad, ...(bangboo && { bangboo }) }
  }
  // The manager replaces its immutable values snapshot on every edit.
  private ordered?: {
    source: readonly ICachedNamedSquad[]
    list: readonly ICachedNamedSquad[]
    periods: Map<string, ReadonlyMap<string, ICachedNamedSquad>>
  }
  private get snapshot() {
    const source = this.values
    if (this.ordered?.source !== source) {
      this.ordered = {
        source,
        list: Object.freeze([...source].sort((a, b) => a.order - b.order)),
        periods: new Map(),
      }
    }
    return this.ordered
  }
  /** In the player's order. */
  get list() {
    return this.snapshot.list
  }
  /** The first squad in player order for each fight in this period. */
  inPeriod(
    mode: EndgameMode,
    period: string
  ): ReadonlyMap<string, ICachedNamedSquad> {
    const { periods, list } = this.snapshot
    const key = `${mode}:${period}`
    const cached = periods.get(key)
    if (cached) return cached
    const squads = new Map<string, ICachedNamedSquad>()
    for (const squad of list) {
      for (const room of squad.rooms) {
        if (
          room.mode === mode &&
          room.period === period &&
          !squads.has(room.room)
        )
          squads.set(room.room, squad)
      }
    }
    periods.set(key, squads)
    return squads
  }
  private get nextOrder() {
    return Math.max(-1, ...this.values.map(({ order }) => order)) + 1
  }
  /** Adds a squad at the end. Undefined if this tab can't save. */
  create(squad: Pick<NamedSquad, 'name' | 'agents' | 'bangboo'>) {
    const id = this.generateKey()
    const order = this.nextOrder
    return this.set(id, { ...squad, order, rooms: [] }) ? id : undefined
  }
  /** Moves a squad to this place in the list. */
  move(id: string, index: number) {
    const ids = this.list.map(({ id }) => id).filter((other) => other !== id)
    if (!this.get(id)) return
    ids.splice(Math.max(index, 0), 0, id)
    this.database.dbMeta.batchEdits(() =>
      ids.forEach((id, order) => {
        if (this.get(id)!.order !== order) this.set(id, { order })
      })
    )
  }
  /** The first squad that is planned for a room. */
  inRoom(room: EndgameRoom) {
    return this.inPeriod(room.mode, room.period).get(room.room)
  }
  /**
   * Plans a squad for a room, or none. A room takes one squad. What was planned
   * for other periods of the mode goes, since those rooms never come back.
   */
  assign(room: EndgameRoom, id: string | undefined) {
    this.database.dbMeta.batchEdits(() => {
      for (const squad of this.list) {
        const rooms = squad.rooms.filter(
          (other) =>
            other.mode !== room.mode ||
            (other.period === room.period && other.room !== room.room)
        )
        if (squad.id === id) rooms.push(room)
        if (JSON.stringify(rooms) !== JSON.stringify(squad.rooms))
          this.set(squad.id, { rooms })
      }
    })
  }
  /** Without the rooms that another squad has. */
  withFreeRooms(squad: NamedSquad): NamedSquad {
    return { ...squad, rooms: squad.rooms.filter((room) => !this.inRoom(room)) }
  }
  /** Brings back a deleted squad, except for rooms that were filled since. */
  restore({ id, ...squad }: ICachedNamedSquad) {
    const isFree = !this.get(id) && !this.isSkipped(id)
    const restoredId = isFree ? id : this.generateKey()
    return this.replace(restoredId, this.withFreeRooms(squad))
      ? restoredId
      : undefined
  }
}
