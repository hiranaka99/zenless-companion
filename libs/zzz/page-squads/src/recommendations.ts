import {
  allCharacterKeys,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import {
  type EndgameMode,
  maxNamedSquadAgents,
} from '@zenless-companion/zzz/db'
import {
  type EndgameFight,
  fetchPublicJson,
  type Period,
} from '@zenless-companion/zzz/db-ui'
import { z } from 'zod'
import fullNames from '../../dm-localization/assets/locales/en/charFullNames_gen.json'
import names from '../../dm-localization/assets/locales/en/charNames_gen.json'

// Labz55 Performance Explorer public dataset and attribution:
// https://labz55.com/zzzteamforge/en/performance-explorer/data-usage/1-0
const base = 'https://labz55.com/data/performance-explorer'
export const explorer =
  'https://labz55.com/zzzteamforge/en/performance-explorer'
const content = {
  deadlyAssault: 'Deadly Assault',
  shiyuDefense: 'Shiyu Defense',
}

// English names in the 3.4 feeds below and HakushinData c89ce79 character files.
// Resolve exact names only. In particular, Billy and Starlight - Billy are distinct.
const agents = new Map<string, CharacterKey>([
  ['Starlight - Billy Kid', 'StarlightBilly'],
  ['Piper Wheel', 'Piper'],
])
for (const key of allCharacterKeys) {
  agents.set(fullNames[key], key)
  agents.set(names[key], key)
}

// Match the enemy, not the room order. Labz55 uses two other names in
// https://labz55.com/data/performance-explorer/rotations/da-3-4-phase-2/bootstrap.json
// https://static.nanoka.cc/zzz/3.4/en/boss/690521.json
const bossNames = new Map([
  ['The Thrall - Ye Shiyuan', 'Ye Shiyuan the Thrall'],
  ['Newborn Chain - ???', 'Newborn Chain'],
])

const rotation = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,80}$/),
  content: z.string(),
  startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}(T.*)?$/),
})
const manifest = z.object({
  schemaVersion: z.literal(1),
  rotations: z.array(z.unknown()),
})
const data = z.object({
  schemaVersion: z.literal(1),
  rotation,
  teamPages: z.array(z.object({ teams: z.array(z.unknown()) })),
})
const lineup = z.object({
  rotationId: z.string(),
  boss: z.string().min(1),
  sourceCount: z.number().int().positive(),
  team: z
    .array(z.object({ agentName: z.string() }))
    .length(maxNamedSquadAgents),
})

type Recommendation = { agents: CharacterKey[]; sources: number }
export type Recommendations = {
  url: string
  teams: Map<string, Recommendation[]>
}

function startDay(date: Date) {
  // Both sources give the calendar day of reset. Nanoka uses local time.
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-')
}

async function load(
  mode: EndgameMode,
  period: Period
): Promise<Recommendations> {
  const signal = AbortSignal.timeout(15000)
  const { rotations } = manifest.parse(
    await fetchPublicJson(`${base}/manifest.json`, signal, 256 * 1024)
  )
  const matches = (r: z.infer<typeof rotation>) =>
    r.content === content[mode] &&
    r.startsAt.slice(0, 10) === startDay(period.begin)
  // Some archived rotations have no start date.
  const current = rotations.flatMap((entry) => {
    const r = rotation.safeParse(entry).data
    return r && matches(r) ? [r] : []
  })
  const teams = new Map<string, Recommendation[]>()
  if (current.length !== 1) return { teams, url: explorer }
  const [{ id }] = current
  const result = data.parse(
    await fetchPublicJson(
      `${base}/rotations/${id}/bootstrap.json`,
      signal,
      8 * 1024 * 1024
    )
  )
  if (result.rotation.id !== id || !matches(result.rotation))
    throw new Error('Unexpected rotation')
  for (const page of result.teamPages) {
    for (const entry of page.teams) {
      const row = lineup.safeParse(entry).data
      if (!row || row.rotationId !== id) continue
      const keys = row.team.map(({ agentName }) => agents.get(agentName))
      if (
        !keys.every((key): key is CharacterKey => !!key) ||
        new Set(keys).size !== keys.length
      )
        continue
      const boss = bossNames.get(row.boss) ?? row.boss
      const choices = teams.get(boss) ?? []
      choices.push({ agents: keys, sources: row.sourceCount })
      teams.set(boss, choices)
    }
  }
  return { teams, url: `${explorer}/rotation/${id}` }
}

// Each download covers a whole mode. Share it across the fights of that period.
const requests = new WeakMap<Period, Promise<Recommendations>>()
export function recommendations(mode: EndgameMode, period: Period) {
  const pending = requests.get(period)
  if (pending) return pending
  const request = load(mode, period)
  requests.set(period, request)
  request.then(
    ({ teams }) => {
      if (!teams.size) requests.delete(period)
    },
    () => requests.delete(period)
  )
  return request
}

export function teamsFor(fight: EndgameFight, { teams }: Recommendations) {
  const names = new Set([
    fight.name,
    ...fight.enemies.map((enemy) => enemy.name),
  ])
  const matches = [...names].flatMap((name) =>
    teams.has(name) ? [teams.get(name)!] : []
  )
  return matches.length === 1 ? matches[0] : []
}
