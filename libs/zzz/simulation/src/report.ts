import type { AttributeKey, CharacterKey } from '@zenless-companion/zzz/consts'
import {
  type AgentActions,
  actionKind,
  anomalyWindows,
  type DamageType,
  type FormulaRef,
  type HeldCondition,
  type NotSimulated,
  type Rotation,
  type RotationResult,
  type TimedEffect,
} from '@zenless-companion/zzz/formula'
import { fightMarkers, type Marker } from './markers.js'

/** Something an Agent does */
export type Move = {
  /** Its recorded name, like `Soldier11.EXSpecialAttackFerventFire` */
  id: string
  /**
   * The row that names it. The recorded name can come from a test version of the
   * game. Missing for moves without damage, such as some parries.
   */
  row?: string
  /** What kind of skill it is, if its name says so */
  kind?: DamageType
}

export type Visit = {
  key: CharacterKey
  atMs: number
  endMs: number
  /** Whether it starts during a Stun */
  stunned: boolean
  moves: Move[]
}

export type Period = { atMs: number; endMs: number }

/** Plain data for the page, much smaller than the replay itself */
export type SimulationReport = {
  durationMs: number
  damage: number
  dps: number
  agents: { key: CharacterKey; damage: number; fieldMs: number }[]
  /** Largest first */
  rows: {
    owner: CharacterKey
    formula: FormulaRef
    attribute?: AttributeKey
    damage: number
  }[]
  visits: Visit[]
  stuns: Period[]
  /**
   * How close the enemy is to a Stun, from 0 to 1. Each value stays until the
   * next one, and it starts at 0
   */
  daze: { atMs: number; value: number }[]
  /** What the enemy suffers from. A new Anomaly ends the last one */
  anomalies: (Period & { attribute: AttributeKey })[]
  /** Those that made a difference, by squad member */
  effects: TimedEffect[]
  /** In order of time */
  markers: Marker[]
  /** Damage of the whole squad in every `sliceMs` */
  slices: number[]
  sliceMs: number
  /** Effects that nothing times. They stay on or off for the whole fight */
  fixed: (Pick<HeldCondition, 'src' | 'sheet' | 'condition'> & {
    on: boolean
  })[]
  notSimulated: NotSimulated[]
  /** Recorded moves that these builds don't have */
  unavailable: Move[]
  rotation: Rotation
}

/** Short enough for a closer look. The chart adds several up */
const sliceMs = 250

type Recorded = ReadonlyMap<CharacterKey, AgentActions | undefined>

/** The row that names a recorded action */
export function move(id: string, recorded: Recorded): Move {
  const at = id.indexOf('.')
  const name = id.slice(at + 1)
  const hits =
    recorded.get(id.slice(0, at) as CharacterKey)?.actions[name]?.hits ?? []
  const shares = new Map<string, number>()
  for (const { formula, share, chance = 1 } of hits) {
    const part = typeof chance === 'number' ? chance : Math.max(...chance)
    shares.set(formula, (shares.get(formula) ?? 0) + share * part)
  }
  const rows = [...shares].sort((a, b) => b[1] - a[1]).map(([row]) => row)
  // Hits of another move can overlap with this one.
  const own = rows.find((row) => name.startsWith(row.replace(/_\d+$/, '')))
  const row = own ?? rows[0]
  const kind = actionKind(name)
  return { id, ...(row && { row }), ...(kind && { kind }) }
}

export function simulationReport(
  rotation: Rotation,
  result: RotationResult,
  recorded: Recorded,
  { effects, daze }: Pick<SimulationReport, 'effects' | 'daze'>,
  gaps: Pick<SimulationReport, 'notSimulated' | 'unavailable'>
): SimulationReport {
  const { ledger, elapsedMs: durationMs, damage, untimed = [], held } = result
  const visits: Visit[] = []
  const slices = Array.from(
    { length: Math.ceil(durationMs / sliceMs) },
    () => 0
  )
  for (const { event, hit, stunned } of ledger) {
    const { atMs } = event
    if (hit) slices[Math.floor(atMs / sliceMs)] += hit.damage
    if (event.type !== 'action') continue
    const { actor: key } = event
    let last = visits.at(-1)
    if (last?.key !== key) {
      if (last) last.endMs = atMs
      last = { key, atMs, endMs: durationMs, stunned, moves: [] }
      visits.push(last)
    }
    last.moves.push(move(event.key, recorded))
  }
  const period = (atMs: number, ms: number): Period => ({
    atMs,
    endMs: Math.min(durationMs, atMs + ms),
  })
  const events = ledger.map(({ event }) => event)
  return {
    durationMs,
    damage,
    dps: damage / (durationMs / 1000),
    agents: result.agents.map(({ owner, damage, fieldMs }) => ({
      key: owner,
      damage,
      fieldMs,
    })),
    rows: result.breakdown
      .filter((row) => row.damage > 0)
      .map(({ owner, formula, attribute, damage }) => ({
        owner,
        formula,
        ...(attribute && { attribute: attribute as AttributeKey }),
        damage,
      }))
      .sort((a, b) => b.damage - a.damage),
    visits,
    stuns: events.flatMap((e) =>
      e.type === 'stun' ? [period(e.atMs, e.durationMs)] : []
    ),
    daze: daze
      .map(({ atMs, value }) => ({
        atMs,
        value: Math.round(value * 100) / 100,
      }))
      .filter(({ value }, i, all) => value !== (all[i - 1]?.value ?? 0)),
    anomalies: anomalyWindows(events).map(({ attribute, from, to }) => ({
      attribute,
      atMs: from,
      endMs: Math.min(durationMs, to),
    })),
    effects,
    markers: fightMarkers(result, (id) => move(id, recorded)),
    slices,
    sliceMs,
    fixed: untimed.map(({ actor, sheet, condition }) => ({
      src: actor,
      sheet,
      condition,
      on: held.some(
        (c) => c.src === actor && c.sheet === sheet && c.condition === condition
      ),
    })),
    ...gaps,
    rotation,
  }
}
