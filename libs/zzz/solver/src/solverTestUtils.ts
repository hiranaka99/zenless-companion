import { objKeyMap } from '@zenless-companion/common/util'
import type { Progress } from '@zenless-companion/game-opt/solver'
import {
  allSkillKeys,
  type CharacterKey,
  type DiscSetKey,
  type DiscSlotKey,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import {
  type ICachedDisc,
  type ICachedWengine,
  initialCharacterData,
} from '@zenless-companion/zzz/db'
import {
  charTagMapNodeEntries,
  discsToTagMapNodeEntries,
  wengineTagMapNodeEntries,
  withMember,
} from '@zenless-companion/zzz/formula'
import { afterEach, beforeEach, vi } from 'vitest'
import { SolverWorker } from '../../../../tools/testing/SolverWorker'
import { createOptimizeRequest, type OptimizeRequestArgs } from './config'
import { type BuildSolver, createBuildSolver } from './index'
import { configFromRequest } from './request'

/** Prepare the same configuration as the TypeScript coordinator, in process. */
export function createOptimizeConfig(
  args: OptimizeRequestArgs,
  setProgress: (progress: Progress) => void = () => {}
) {
  return configFromRequest(createOptimizeRequest(args), setProgress)
}

// TypeScript is the reference in comparison mode and the explicit opt-out.
export const rustDefault =
  process.env['ZZZ_WASM'] !== '0' && process.env['ZZZ_WASM'] !== '1'

/** A Lv. 15 disc with the slot's first main stat and no substats. */
export const disc = (
  slotKey: DiscSlotKey,
  setKey: DiscSetKey
): ICachedDisc => ({
  id: `${setKey}-${slotKey}`,
  setKey,
  slotKey,
  rarity: 'S',
  mainStatKey: discSlotToMainStatKeys[slotKey][0],
  substats: [],
  level: 15,
  location: '',
  lock: false,
  trash: false,
})

export type MemberStats = Partial<ReturnType<typeof initialCharacterData>>
/**
 * A squad member at Lv. 60 in this gear, with every promotion and Core Skill,
 * and the other skills at Lv. 1.
 */
export const wornBy = (
  key: CharacterKey,
  wengine?: ICachedWengine,
  discs: ICachedDisc[] = [],
  stats: MemberStats = {}
) =>
  withMember(
    key,
    ...charTagMapNodeEntries({
      ...initialCharacterData(key),
      level: 60,
      promotion: 5,
      core: 6,
      ...objKeyMap(allSkillKeys, () => 1),
      ...stats,
    }),
    ...(wengine ? wengineTagMapNodeEntries(wengine) : []),
    ...discsToTagMapNodeEntries(discs)
  )

/** A new solver for each test, whose workers run in this process. */
export function solverPerTest(): () => BuildSolver {
  let solver: BuildSolver
  beforeEach(() => {
    vi.stubGlobal('Worker', SolverWorker)
    solver = createBuildSolver()
  })
  afterEach(() => {
    solver.cancel()
    vi.unstubAllGlobals()
  })
  return () => solver
}
