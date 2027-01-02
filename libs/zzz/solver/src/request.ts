import { objKeyMap } from '@zenless-companion/common/util'
import type { BuildResult } from '@zenless-companion/game-opt/solver'
import {
  type Candidate,
  type NumTagFree,
  traverse,
} from '@zenless-companion/pando/engine'
import {
  allDiscSlotKeys,
  type DiscSlotKey,
  getDiscMainStatVal,
  getDiscSubStatBaseVal,
} from '@zenless-companion/zzz/consts'
import type { ICachedDisc, ICachedWengine } from '@zenless-companion/zzz/db'
import {
  getWengineBaseStat,
  getWengineSecondStat,
} from '@zenless-companion/zzz/stats/wengine'
import type { OptimizeRequestArgs } from './config'
import type { DiscStats } from './discRolls'

export type OptimizeRequest = Pick<
  OptimizeRequestArgs,
  | 'allowRainbow'
  | 'wengines'
  | 'discsBySlot'
  | 'setFilter2'
  | 'setFilter4'
  | 'numWorkers'
  | 'numOfBuilds'
> & {
  ty: 'init'
  /** The score, then the formula of each limit */
  nodes: NumTagFree[]
  /** What a build needs of each of the `nodes` */
  minimum: number[]
}

/** Original slot ranks, even when identical copies are separated. */
export function wengineGroups(wengines: OptimizeRequest['wengines']) {
  const groups = new Map<string, number[]>()
  for (const [
    rank,
    { key, level, modification, phase },
  ] of wengines.entries()) {
    const signature = `${key}:${level}:${modification}:${phase}`
    const copies = groups.get(signature)
    if (copies) copies.push(rank)
    else groups.set(signature, [rank])
  }
  return [...groups.values()]
}

/** The stats and set counts that detached formulas still read. */
export function readStats(nodes: OptimizeRequest['nodes']) {
  const reads = new Set<string>()
  traverse(nodes, (node, visit) => {
    if (node.op === 'read') reads.add(node.tag['q']!)
    node.br.forEach(visit)
    node.x.forEach(visit)
  })
  return reads
}

export function slotCandidates(
  { wengines, discsBySlot }: OptimizeRequest,
  reads: Set<string>
): Candidate<string>[][] {
  return [
    wengines.map((engine) => wengineCandidate(engine, reads)),
    ...allDiscSlotKeys.map((slot) =>
      discsBySlot[slot].map((disc) => discCandidate(disc, reads))
    ),
  ]
}

export type SolvedBuild = {
  wengineId: string
  discIds: Record<DiscSlotKey, string>
  value: number
  /** What each of the requested `hitFrames` adds to `value` */
  hitValues?: number[]
  /** What it has of the requested `secondStat` */
  secondValue?: number
}

/** Reads the IDs back in the order `slotCandidates` lists the slots. */
export function decodeBuild({
  ids: [wengineId, ...discs],
  value,
}: BuildResult<string>): SolvedBuild {
  return {
    wengineId,
    discIds: objKeyMap(allDiscSlotKeys, (_slot, index) => discs[index]),
    value,
  }
}

export function discCandidate(
  disc: ICachedDisc,
  reads: Set<string>
): Candidate<string> {
  return { id: disc.id, ...discStats(disc, reads) } as Candidate<string>
}

export function discStats(
  { mainStatKey, level, rarity, setKey, substats }: DiscStats,
  reads: Set<string>,
  candidate: Record<string, number> = {}
) {
  if (reads.has(mainStatKey))
    candidate[mainStatKey] = getDiscMainStatVal(rarity, mainStatKey, level)
  for (const { key, upgrades } of substats)
    if (key && upgrades && reads.has(key))
      candidate[key] = getDiscSubStatBaseVal(key, rarity) * upgrades
  if (reads.has(setKey)) candidate[setKey] = 1
  return candidate
}

/** What a W-Engine adds to each of the `reads`. */
export function wengineCandidate(
  wengine: ICachedWengine,
  reads: Set<string>
): Candidate<string> {
  const { id, key, level: lvl, modification, phase } = wengine
  const candidate = { id } as Candidate<string>
  // Only one W-Engine is selected. Its count gates the matching sheet, so
  // all sheets can read the same two candidate values.
  if (reads.has('wengineBase'))
    candidate['wengineBase'] = getWengineBaseStat(key, lvl, modification)
  if (reads.has('wengineSecond'))
    candidate['wengineSecond'] = getWengineSecondStat(key, modification)
  if (reads.has('lvl')) candidate['lvl'] = lvl
  if (reads.has('modification')) candidate['modification'] = modification
  if (reads.has('phase')) candidate['phase'] = phase
  if (reads.has(key)) candidate[key] = 1
  return candidate
}
