import type { IZenlessObjectDescription } from '../Interfaces'
import type { ZzzDatabase } from './Database'
import type { NamedSquad } from './DataManagers/NamedSquadDataManager'

const contentKey = ({ name, agents, bangboo }: NamedSquad) =>
  JSON.stringify([name, agents, bangboo])

/**
 * Adds the named squads of a file that the slot doesn't have yet. Stored ones
 * always stay, as IDs are counters and can't tell which one a row means. Equal
 * squads count one by one, so the same file adds nothing the second time.
 */
export function importNamedSquads(
  { namedSquads }: ZzzDatabase,
  zood: IZenlessObjectDescription
) {
  const rows = zood[namedSquads.dataKey]
  if (!Array.isArray(rows)) return
  const stored = new Map<string, string[]>()
  for (const squad of namedSquads.values) {
    const key = contentKey(squad)
    stored.set(key, [...(stored.get(key) ?? []), squad.id])
  }
  const isEmpty = !namedSquads.size
  const ids = rows.map((row): string | undefined =>
    typeof row?.id === 'string' ? row.id : undefined
  )
  const taken = new Set([
    ...namedSquads.keys,
    ...ids.filter((id) => id !== undefined),
  ])
  const added: { id: string | undefined; squad: NamedSquad }[] = []
  rows.forEach((row, i) => {
    const squad = namedSquads.validate(row)
    if (!squad) return
    const match = stored.get(contentKey(squad))?.shift()
    if (!match) {
      added.push({ id: ids[i], squad })
      return
    }
    const { rooms } = namedSquads.withFreeRooms(squad)
    if (rooms.length)
      namedSquads.set(match, (old) => ({ rooms: [...old.rooms, ...rooms] }))
  })

  const end = Math.max(-1, ...namedSquads.values.map(({ order }) => order)) + 1
  const places = new Map(
    [...added]
      .sort((a, b) => a.squad.order - b.squad.order)
      .map(({ squad }, i) => [squad, end + i])
  )
  for (const { id, squad } of added) {
    const isFree =
      id !== undefined &&
      namedSquads.canReload(id) &&
      !namedSquads.isSkipped(id) &&
      !namedSquads.get(id)
    const storedId = isFree ? id : namedSquads.generateKey(taken)
    taken.add(storedId)
    namedSquads.replace(storedId, {
      ...namedSquads.withFreeRooms(squad),
      // A restored copy is the same again.
      order: isEmpty ? squad.order : places.get(squad)!,
    })
  }
}
