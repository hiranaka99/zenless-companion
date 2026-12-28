import type {
  CharacterKey,
  MilestoneKey,
  SkillKey,
  WengineKey,
} from '@zenless-companion/zzz/consts'
import {
  isUnknownStoredCharacter,
  isUnknownStoredWengine,
  parseCharacter,
  parseWengine,
} from '@zenless-companion/zzz/schema'
import type { IZZZDatabase } from '../../Interfaces'
import type { ZzzDatabase } from '../Database'
import { DataEntry } from '../DataEntry'

/** The levels that the player wants an Agent to reach. */
export type UpgradePlan = Record<SkillKey, number> & {
  agent: CharacterKey
  level: number
  promotion: MilestoneKey
  core: number
  wengine?: { key: WengineKey; level: number; modification: MilestoneKey }
}
export type UpgradePlans = {
  /** One per Agent. The first gets the materials first. */
  plans: UpgradePlan[]
  /** Rows with an Agent or W-Engine that this version doesn't know. */
  unknown: unknown[]
}

const isRecord = (row: unknown): row is Record<string, unknown> =>
  !!row && typeof row === 'object' && !Array.isArray(row)

function isUnknown({ agent, wengine }: Record<string, unknown>) {
  return (
    isUnknownStoredCharacter({ key: agent }) || isUnknownStoredWengine(wengine)
  )
}

function parsePlan(row: Record<string, unknown>): UpgradePlan | undefined {
  const target = parseCharacter({ ...row, key: row['agent'] })
  if (!target) return undefined
  const { key: agent, level, promotion, core } = target
  const { basic, dodge, assist, special, chain } = target
  const wengine = parseWengine(row['wengine'])
  return {
    agent,
    level,
    promotion,
    basic,
    dodge,
    assist,
    special,
    chain,
    core,
    ...(wengine && {
      wengine: {
        key: wengine.key,
        level: wengine.level,
        modification: wengine.modification,
      },
    }),
  }
}

function parsePlans(rows: unknown[]): UpgradePlans {
  const plans = new Map<CharacterKey, UpgradePlan>()
  const unknown: unknown[] = []
  for (const row of rows) {
    if (!isRecord(row)) continue
    if (isUnknown(row)) {
      unknown.push(row)
      continue
    }
    const plan = parsePlan(row)
    if (plan && !plans.has(plan.agent)) plans.set(plan.agent, plan)
  }
  return { plans: [...plans.values()], unknown }
}

const rowsOf = ({ plans, unknown }: UpgradePlans) => [...plans, ...unknown]

/** The player's upgrade plans, in their order. */
export class PlansEntry extends DataEntry<'plans', UpgradePlans> {
  constructor(database: ZzzDatabase, initial?: UpgradePlans) {
    super(database, 'plans', () => ({ plans: [], unknown: [] }), initial)
  }
  override validate(obj: unknown) {
    if (!isRecord(obj)) return undefined
    const { plans, unknown } = obj
    // A row can be known since an update.
    return parsePlans(
      [plans, unknown].flatMap((rows) => (Array.isArray(rows) ? rows : []))
    )
  }
  get isEmpty() {
    return !rowsOf(this.data).length
  }
  private save(plans: UpgradePlan[]) {
    const valid = this.validate({ ...this.data, plans })
    return !!valid && this.replace(valid)
  }
  /** Changes the plan of an Agent, or adds it at the end. */
  put(plan: UpgradePlan) {
    const { plans } = this.data
    const isNew = !plans.some(({ agent }) => agent === plan.agent)
    return this.save(
      isNew
        ? [...plans, plan]
        : plans.map((old) => (old.agent === plan.agent ? plan : old))
    )
  }
  removePlan(agent: CharacterKey) {
    return this.save(this.data.plans.filter((plan) => plan.agent !== agent))
  }
  /** Puts a plan at another place in the order. */
  move(agent: CharacterKey, index: number) {
    const plan = this.data.plans.find((plan) => plan.agent === agent)
    if (!plan) return false
    const plans = this.data.plans.filter((other) => other !== plan)
    plans.splice(index, 0, plan)
    return this.save(plans)
  }
  /**
   * Takes the plans of a file. A file without any says nothing about them, so
   * then the stored ones stay. False if nothing changed.
   */
  receive(rows: unknown, keepNotInImport: boolean) {
    if (!Array.isArray(rows)) return false
    const received = parsePlans(rows)
    if (!rowsOf(received).length) return false
    if (!keepNotInImport) return this.replace(received)
    const { plans, unknown } = this.data
    const inFile = new Map(received.plans.map((plan) => [plan.agent, plan]))
    const kept = new Set(plans.map(({ agent }) => agent))
    const known = new Set(unknown.map((row) => JSON.stringify(row)))
    return this.replace({
      plans: [
        ...plans.map((plan) => inFile.get(plan.agent) ?? plan),
        ...received.plans.filter(({ agent }) => !kept.has(agent)),
      ],
      unknown: [
        ...unknown,
        ...received.unknown.filter((row) => !known.has(JSON.stringify(row))),
      ],
    })
  }
  override exportZOOD(zoodDb: IZZZDatabase) {
    if (!this.isEmpty) zoodDb[this.dataKey] = rowsOf(this.data)
  }
  /** An upload calls `receive`, as it depends on its options. */
  override importZOOD() {}
}
