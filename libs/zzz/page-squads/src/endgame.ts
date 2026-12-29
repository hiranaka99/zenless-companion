import type {
  AttributeKey,
  BangbooKey,
  CharacterKey,
} from '@zenless-companion/zzz/consts'
import type {
  EndgameMode,
  EndgameRoom,
  ICachedNamedSquad,
} from '@zenless-companion/zzz/db'
import type { EndgameFight, EndgameStage } from '@zenless-companion/zzz/db-ui'

/** What the game lets only one squad of a stage use. */
type SquadRule = 'agentsAndBangboo' | 'agents'

/**
 * Only rules that the game states. ZZZ 3.4:
 * - Deadly Assault: "During one session of Deadly Assault, the Agents and Bangboo
 *   used cannot be repeated."
 *   https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/TextMap/TextMap_ENTemplateTb.json#L86919
 * - Fifth Frontier: "3 separate rooms, where Agents for each individual room must
 *   be different."
 *   https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/TextMap/TextMap_ENTemplateTb.json#L148838
 *
 * No text says whether the other frontiers, or Trial and Adversity together,
 * have such a rule.
 */
const rules: Partial<Record<EndgameStage['kind'], SquadRule>> = {
  trial: 'agentsAndBangboo',
  lastFrontier: 'agents',
}
const ruleOf = ({ kind }: Pick<EndgameStage, 'kind'>) => rules[kind]

/** The rooms of a period count from 1 within their stage. */
export type RoomPlace = {
  stage: EndgameStage
  fight: EndgameFight
  index: number
}

export type FightPlan = {
  mode: EndgameMode
  period: string
  places: readonly RoomPlace[]
  assignments: ReadonlyMap<string, ICachedNamedSquad>
}

export const roomsOf = (stages: readonly EndgameStage[]): RoomPlace[] =>
  stages.flatMap((stage) =>
    stage.fights.map((fight, i) => ({ stage, fight, index: i + 1 }))
  )

export type Overlap = {
  place: RoomPlace
  agents: CharacterKey[]
  bangboo?: BangbooKey
  /** Whether the game doesn't allow it. Otherwise it is only worth knowing. */
  forbidden: boolean
}

type Lineup = Pick<ICachedNamedSquad, 'agents' | 'bangboo'>

/**
 * Where else a squad's Agents are planned. Frontiers are fought one by one, so
 * only the rooms of the same one count. Deadly Assault counts as a whole.
 */
export function overlapsOf(
  mode: EndgameMode,
  places: readonly RoomPlace[],
  place: RoomPlace,
  squad: Lineup,
  squads: ReadonlyMap<string, Lineup>
): Overlap[] {
  return places.flatMap((other): Overlap[] => {
    if (other.fight.id === place.fight.id) return []
    const sameStage = other.stage.id === place.stage.id
    if (!sameStage && mode === 'shiyuDefense') return []
    const rival = squads.get(other.fight.id)
    if (!rival) return []
    const rule = sameStage ? ruleOf(place.stage) : undefined
    const agents = squad.agents.filter((key) => rival.agents.includes(key))
    const bangboo =
      rule !== 'agents' && squad.bangboo === rival.bangboo
        ? squad.bangboo
        : undefined
    return agents.length || bangboo
      ? [
          {
            place: other,
            agents,
            ...(bangboo && { bangboo }),
            forbidden: !!rule,
          },
        ]
      : []
  })
}

/** The Agents whose Attribute the enemies of a fight are weak to. */
export function agentsMatching<Key extends CharacterKey>(
  agents: readonly Key[],
  { weaknesses }: Pick<EndgameFight, 'weaknesses'>,
  attributeOf: (key: Key) => AttributeKey
): Key[] {
  const weak = new Set<AttributeKey>(weaknesses)
  return agents.filter((key) => weak.has(attributeOf(key)))
}

const stageOrder: EndgameStage['kind'][] = [
  'trial',
  'adversity',
  'lastFrontier',
]
/** Trial goes first in Deadly Assault, and the hardest frontier in the other. */
export function sortStages(stages: readonly EndgameStage[]): EndgameStage[] {
  const place = ({ kind }: EndgameStage) => {
    const index = stageOrder.indexOf(kind)
    return index < 0 ? stageOrder.length : index
  }
  return stages
    .filter(({ fights }) => fights.length)
    .sort((a, b) => place(a) - place(b) || (b.number ?? 0) - (a.number ?? 0))
}

export const roomOf = (
  mode: EndgameMode,
  period: string,
  { id }: Pick<EndgameFight, 'id'>
): EndgameRoom => ({ mode, period, room: id })

const day = 24 * 60 * 60 * 1000
/** Calendar days from now until the end, as the player counts them. */
export function daysUntil(end: Date, now = new Date()) {
  const midnight = (date: Date) =>
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  return Math.round((midnight(end) - midnight(now)) / day)
}
