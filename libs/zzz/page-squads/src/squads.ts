import {
  allDiscSlotKeys,
  type BangbooKey,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import {
  defaultTeam,
  type NamedSquad,
  teamCharacterKeys,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'

/** What an Agent lacks before they can fight at full strength. */
export type GearGaps =
  | { owned: false }
  | { owned: true; wengine: boolean; discs: number }

type Equipment = {
  equippedWengine?: string
  equippedDiscs: Partial<Record<(typeof allDiscSlotKeys)[number], string>>
}

/** Undefined if nothing is missing. */
export function gearGaps(agent: Equipment | undefined): GearGaps | undefined {
  if (!agent) return { owned: false }
  const wengine = !agent.equippedWengine
  const discs = allDiscSlotKeys.filter(
    (slot) => !agent.equippedDiscs[slot]
  ).length
  return wengine || discs ? { owned: true, wengine, discs } : undefined
}

type Lineup = Pick<NamedSquad, 'agents' | 'bangboo'>

export type OptimizeChange = {
  teammates: { before: CharacterKey[]; after: CharacterKey[] }
  /** A squad without a Bangboo leaves the one in Optimize as it is. */
  bangboo: { before?: BangbooKey; after?: BangbooKey }
  changesTeammates: boolean
  changesBangboo: boolean
}

/** What "Use in Optimize" replaces for one Agent of the squad. */
export function planOptimize(
  { teams }: Pick<ZzzDatabase, 'teams'>,
  { agents, bangboo }: Lineup,
  agent: CharacterKey
): OptimizeChange {
  const team = teams.get(agent) ?? defaultTeam(agent)
  const before = teamCharacterKeys(team).slice(1)
  const after = agents.filter((key) => key !== agent)
  const bangbooBefore = team.bangboo?.key
  return {
    teammates: { before, after },
    bangboo: { before: bangbooBefore, after: bangboo ?? bangbooBefore },
    // Their order changes nothing.
    changesTeammates:
      before.length !== after.length ||
      before.some((key) => !after.includes(key)),
    changesBangboo: !!bangboo && bangboo !== bangbooBefore,
  }
}

/**
 * Makes the squad the one of this Agent in Optimize, with the same functions as
 * the pickers there. False if this tab can't save.
 */
export function applyToOptimize(
  database: ZzzDatabase,
  squad: Lineup,
  agent: CharacterKey
) {
  if (!database.isCurrent()) return false
  const { teammates, bangboo, changesTeammates, changesBangboo } = planOptimize(
    database,
    squad,
    agent
  )
  const { chars, teams } = database
  database.dbMeta.batchEdits(() => {
    for (const key of squad.agents) chars.getOrCreate(key)
    if (changesTeammates) {
      for (
        let i = teammates.before.length - 1;
        i >= teammates.after.length;
        i--
      )
        teams.setTeammate(agent, null, i)
      teammates.after.forEach((key, i) => teams.setTeammate(agent, key, i))
    }
    if (changesBangboo) teams.setBangboo(agent, bangboo.after!)
  })
  return true
}
