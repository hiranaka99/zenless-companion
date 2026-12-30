import { objKeyMap } from '@zenless-companion/common/util'
import type { Progress } from '@zenless-companion/game-opt/solver'
import {
  allCharacterKeys,
  allDiscSlotKeys,
  type CharacterKey,
  discSlotToMainStatKeys,
} from '@zenless-companion/zzz/consts'
import {
  defaultOptConfig,
  isDisc,
  takenPieces,
  type ZzzDatabase,
} from '@zenless-companion/zzz/db'
import {
  calculateSetup,
  readAgentSetup,
  setupAfterEquip,
  targetFrames,
} from '@zenless-companion/zzz/formula-ui'
import {
  createBuildSolver,
  getEligibleEquipment,
  type SolvedBuild,
} from '@zenless-companion/zzz/solver'
import { z } from 'zod'
import { compare, score } from './calculate'
import { comparableGain, gain, setsOf } from './gearMetrics'
import { discSets, loadoutRequest, stageLoadouts } from './loadouts'
import { gameVersion } from './skills'
import {
  enemyState,
  prepareSquad,
  savedSearchTarget,
  squadRequest,
} from './squadSetup'

const key = z.enum(allCharacterKeys)
const request = z.object({
  agent: key,
  squad: squadRequest.optional(),
  enemyState: z.enum(['saved', 'stunned', 'unstunned']).default('saved'),
  loadouts: loadoutRequest.shape.loadouts.optional(),
  borrowing: z.enum(['none', 'allow', 'compare']).default('compare'),
  borrowFrom: z.array(key).optional(),
  protect: z.array(key).default([]),
  filters: z.enum(['saved', 'mixed', 'inventory']).default('saved'),
  pin: z.array(z.enum(allDiscSlotKeys)).default([]),
  excludePieces: z.array(z.string().min(1).max(100)).max(100).default([]),
  limit: z.number().int().min(1).max(5).default(2),
})

export async function trialSearch(
  snapshot: ZzzDatabase,
  input: unknown,
  signal?: AbortSignal
) {
  const deadline = Date.now() + 35000
  if (!input || typeof input !== 'object' || !('searches' in input))
    return search(snapshot, request.parse(input), deadline, signal)
  const { searches } = z
    .strictObject({
      session: z.uuid().optional(),
      searches: z.array(request.strict()).min(1).max(9),
    })
    .parse(input)
  const results = []
  const cache = new Map<string, Awaited<ReturnType<typeof search>>>()
  for (const options of searches) {
    signal?.throwIfAborted()
    const { agent } = options
    const id = JSON.stringify(options)
    try {
      let result = cache.get(id)
      if (!result) {
        if (Date.now() >= deadline) {
          results.push({
            agent,
            complete: false,
            error: 'Batch budget reached. Retry this search separately.',
          })
          continue
        }
        result = await search(snapshot, options, deadline, signal, true)
        cache.set(id, result)
      }
      const {
        complete,
        baseline,
        targetAgent,
        enemyState,
        combat,
        filters,
        tradeoffs,
        builds,
        runs,
        currentSets,
        squad,
      } = result
      results.push({
        agent,
        complete,
        targetAgent,
        members: squad.members,
        combat,
        enemyState,
        filters,
        baseline,
        currentSets,
        tradeoffs,
        builds,
        runs: runs.map(({ scope, complete, best }) => ({
          scope,
          complete,
          best,
        })),
      })
    } catch (error) {
      signal?.throwIfAborted()
      results.push({
        agent,
        complete: false,
        error: error instanceof Error ? error.message : 'Search failed.',
      })
    }
  }
  return {
    gameVersion,
    results,
    guidance:
      'Independent searches in request order. They may reuse pieces. Check complete and errors, retry unfinished searches separately and verify all choices together with compare_squads. Tradeoffs use zero-based buildIndex. Restricted scopes sample donor pools. Direct swaps use donors’ saved targets. Use get_disc_sets for set effects.',
  }
}

async function search(
  snapshot: ZzzDatabase,
  options: z.infer<typeof request>,
  deadline: number,
  signal?: AbortSignal,
  compact = false
) {
  const { agent, borrowing, filters, pin } = options
  const reserved = options.loadouts ?? []
  if (reserved.some((l) => l.agent === agent))
    throw new Error(
      'Use pin for the searched Agent. Loadouts reserve other Agents’ equipment.'
    )
  const db = reserved.length ? stageLoadouts(snapshot, reserved).next : snapshot
  const base = await prepareSquad(
    db,
    options.squad ?? { target: savedSearchTarget(db, agent), preset: 'saved' },
    signal,
    undefined,
    agent
  )
  if (base.combat.gazeShortfall) throw new Error(base.combat.gazeShortfall)
  const setup =
    options.enemyState === 'saved'
      ? base
      : enemyState(base, options.enemyState === 'stunned')
  const wearer = [setup.agent, ...setup.teammates].find(
    (m) => m.character.key === agent
  )
  if (!wearer)
    throw new Error('The searched Agent must be a member of the target squad.')
  if (!wearer.wengine)
    throw new Error(
      'Disc Search requires an equipped W-Engine. The trial keeps it fixed.'
    )
  signal?.throwIfAborted()
  const { calc, target } = calculateSetup(setup)
  const frames = targetFrames(target, [], agent) ?? []
  if (!frames?.length || target.hits.some((h) => !h.available))
    throw new Error(
      'Choose an available Optimize target in Companion before searching.'
    )
  const team = db.teams.get(agent)
  const config =
    db.optConfigs.get(
      team?.teammates.find((m) => m.characterKey === agent)?.optConfigId
    ) ?? defaultOptConfig(agent)
  const protectedAgents = db.chars.keys.filter(
    (k) =>
      k !== agent &&
      (setup.squad.members.includes(k) ||
        options.protect.includes(k) ||
        reserved.some((l) => l.agent === k) ||
        db.charMeta.get(k).keepGear)
  )
  const rules = {
    ...config,
    optWengine: false,
    useEquipped: borrowing !== 'none',
    ...(filters === 'saved'
      ? {}
      : { setFilter2: [], setFilter4: [], allowRainbow: true }),
    ...(filters === 'inventory'
      ? {
          levelLow: 0,
          levelHigh: 15,
          slot4: discSlotToMainStatKeys['4'],
          slot5: discSlotToMainStatKeys['5'],
          slot6: discSlotToMainStatKeys['6'],
        }
      : {}),
  }
  const { wengines, discsBySlot } = getEligibleEquipment(
    agent,
    protectedAgents,
    rules,
    db.discs.values,
    db.wengines.values
  )
  const worn = db.chars.get(agent)!.equippedDiscs
  for (const slot of allDiscSlotKeys)
    discsBySlot[slot] = discsBySlot[slot].filter(
      (d) =>
        (!pin.includes(slot) || worn[slot] === d.id) &&
        !options.excludePieces.includes(d.id) &&
        (!d.location ||
          d.location === agent ||
          !options.borrowFrom ||
          options.borrowFrom.includes(d.location))
    )
  const candidates = [
    ...new Set(
      allDiscSlotKeys.flatMap((s) =>
        discsBySlot[s].flatMap((d) =>
          d.location && d.location !== agent ? [d.location] : []
        )
      )
    ),
  ]
  const solver = createBuildSolver()
  const cancel = () => solver.cancel()
  signal?.addEventListener('abort', cancel, { once: true })
  let interrupted = false
  const runs: {
    scope: string
    owners: CharacterKey[]
    complete: boolean
    computed?: number
    skipped?: number
    total?: number
    best: number | null
  }[] = []
  const selected = new Map<string, { build: SolvedBuild; run: number }>()
  function owners(build: SolvedBuild) {
    return [
      ...new Set(
        Object.values(build.discIds).flatMap((id) => {
          const k = db.discs.get(id)?.location
          return k && k !== agent ? [k] : []
        })
      ),
    ]
  }
  const seen = new Map<string, SolvedBuild[]>()
  async function solve(scope: string, allowed: CharacterKey[], count: number) {
    signal?.throwIfAborted()
    const signature = [...allowed].sort().join(',')
    const cached = seen.get(signature)
    if (cached) return cached
    if (interrupted || Date.now() >= deadline) {
      interrupted = true
      return []
    }
    const slots = objKeyMap(allDiscSlotKeys, (s) =>
      discsBySlot[s].filter(
        (d) =>
          !d.location || d.location === agent || allowed.includes(d.location)
      )
    )
    let progress: Progress | undefined
    let builds: SolvedBuild[] = []
    const stop = setTimeout(
      () => {
        interrupted = true
        solver.stop()
      },
      Math.max(1, deadline - Date.now())
    )
    try {
      if (wengines.length && allDiscSlotKeys.every((s) => slots[s].length)) {
        builds = await solver.findBuilds(
          {
            characterKey: agent,
            calc,
            target: frames,
            statFilters: rules.statFilters,
            setFilter2: rules.setFilter2,
            setFilter4: rules.setFilter4,
            allowRainbow: rules.allowRainbow,
            discsBySlot: slots,
            wengines,
            numWorkers: 1,
            numOfBuilds: count,
          },
          (p) => {
            progress = p
          }
        )
      }
    } finally {
      clearTimeout(stop)
    }
    signal?.throwIfAborted()
    const run = runs.length
    runs.push({
      scope,
      owners: allowed,
      complete: !interrupted,
      computed: progress?.computed,
      skipped: progress?.skipped,
      total: progress?.total,
      best: builds[0]?.value ?? null,
    })
    seen.set(signature, builds)
    for (const build of builds) {
      const id = Object.values(build.discIds).join(',')
      if (!selected.has(id)) selected.set(id, { build, run })
    }
    return builds
  }
  try {
    if (borrowing !== 'allow') await solve('spare', [], options.limit)
    if (borrowing !== 'none') {
      let [best] = await solve('permitted', candidates, options.limit)
      // Remove one donor at a time and keep the strongest smaller pool.
      // These sub-searches are exact for their named pools only.
      if (borrowing === 'compare' && best) {
        const original = owners(best)
        while (best && !interrupted) {
          const donors = owners(best)
          if (donors.length <= 1) break
          const smaller: SolvedBuild[] = []
          for (const drop of donors) {
            const [next] = await solve(
              'restricted',
              donors.filter((k) => k !== drop),
              1
            )
            if (next) smaller.push(next)
          }
          if (!smaller.length) break
          best = smaller.sort((a, b) => b.value - a.value)[0]
        }
        // A donor dropped early may still be the best single-owner option.
        if (original.length > 1)
          for (const owner of original) await solve('restricted', [owner], 1)
      }
    }
  } finally {
    signal?.removeEventListener('abort', cancel)
    solver.cancel()
  }
  // Only order the returned ties. A limited solver run need not enumerate
  // every build at the cap, and the objective value stays unchanged.
  const swaps = (build: SolvedBuild) =>
    allDiscSlotKeys.filter((slot) => build.discIds[slot] !== worn[slot]).length
  const sorted = [...selected.values()].sort(
    (a, b) =>
      b.build.value - a.build.value ||
      owners(a.build).length - owners(b.build).length ||
      swaps(a.build) - swaps(b.build)
  )
  const builds = []
  const baseline = await score(setup)
  const sets = new Set(wearer.discs.map((d) => d.setKey))
  const donorBaselines = new Map<
    CharacterKey,
    Awaited<ReturnType<typeof score>>
  >()
  const perCount = new Map<number, number>()
  for (const { build, run } of sorted) {
    const donors = owners(build)
    if (
      runs[run].scope === 'restricted' &&
      (perCount.get(donors.length) ?? 0) >= options.limit
    )
      continue
    perCount.set(donors.length, (perCount.get(donors.length) ?? 0) + 1)
    signal?.throwIfAborted()
    const pieces = allDiscSlotKeys.map((slot) => build.discIds[slot])
    const discs = pieces.map((id) => db.discs.get(id)!)
    for (const disc of discs) sets.add(disc.setKey)
    const plan = compare(db, agent, pieces)
    const others = []
    for (const owner of takenPieces(plan).keys()) {
      const current = readAgentSetup(db, owner)!
      const before = donorBaselines.get(owner) ?? (await score(current))
      donorBaselines.set(owner, before)
      others.push({
        agent: owner,
        before,
        after: await score(setupAfterEquip(current, plan)),
      })
    }
    const proposed = await score(setupAfterEquip(setup, plan))
    if (
      proposed.value == null ||
      Math.abs(proposed.value - build.value) >
        1e-5 * Math.max(1, Math.abs(build.value))
    )
      throw new Error(
        'The calculator and solver disagree for this squad. No ranking is available.'
      )
    builds.push({
      run,
      pieces,
      donors,
      sets: setsOf(discs),
      value: proposed.value,
      supportObjective: proposed.supportObjective,
      gazeAssumptions: proposed.gazeAssumptions,
      percent: comparableGain(baseline, proposed),
      changes: discs
        .filter((d) => d.location !== agent)
        .map((d) => ({
          slot: d.slotKey,
          id: d.id,
          set: d.setKey,
          main: d.mainStatKey,
          level: d.level,
          from: d.location || null,
        })),
      directSwaps: others.map((row) => {
        const before = db.discs.values.filter((d) => d.location === row.agent)
        const after = before.filter((d) => !pieces.includes(d.id))
        for (const { incoming, displaced } of plan.slots)
          if (incoming.location === row.agent && displaced && isDisc(displaced))
            after.push(displaced)
        const remaining = setsOf(after)
        const lostBonuses = setsOf(before).filter(
          ({ key, bonus }) =>
            bonus > (remaining.find((r) => r.key === key)?.bonus ?? 0)
        )
        for (const { key } of lostBonuses) sets.add(key)
        return {
          agent: row.agent,
          target: row.before.hits,
          percent: comparableGain(row.before, row.after),
          empty: plan.empty?.[row.agent] ?? [],
          lostBonuses,
        }
      }),
    })
  }
  // Identify the strongest returned example at each level of borrowing.
  const verified = builds.slice()
  const tiers = new Map<number, number>()
  verified.forEach(({ donors, value }, index) => {
    const current = tiers.get(donors.length)
    if (
      current === undefined ||
      (value ?? Number.NEGATIVE_INFINITY) >
        (verified[current].value ?? Number.NEGATIVE_INFINITY)
    )
      tiers.set(donors.length, index)
  })
  const ranked = [...tiers.values()].sort(
    (a, b) => verified[a].donors.length - verified[b].donors.length
  )
  const tradeoffs = ranked.map((index, i) => {
    const build = verified[index]
    const previous = verified[ranked[i - 1]]
    return {
      buildIndex: index,
      donors: build.donors,
      percentVsCurrent: build.percent,
      percentVsFewerDonors: previous ? gain(previous.value, build.value) : null,
    }
  })
  return {
    gameVersion,
    agent,
    complete: !interrupted,
    baseline,
    tradeoffs,
    currentSets: setsOf(wearer.discs),
    squad: setup.squad,
    combat: base.combat,
    fixedWengine: wearer.wengine,
    targetAgent: setup.agent.character.key,
    reserved,
    enemyState: options.enemyState,
    protectedAgents,
    filters,
    applied: {
      levelLow: rules.levelLow,
      levelHigh: rules.levelHigh,
      slot4: rules.slot4,
      slot5: rules.slot5,
      slot6: rules.slot6,
      statFilters: rules.statFilters,
      setFilter2: rules.setFilter2,
      setFilter4: rules.setFilter4,
      allowRainbow: rules.allowRainbow,
      pin,
      excluded: options.excludePieces,
    },
    eligible: objKeyMap(allDiscSlotKeys, (s) => discsBySlot[s].length),
    runs,
    builds,
    discSets: compact ? undefined : await discSets([...sets]),
    guidance:
      'Run and build indices start at zero. Tradeoffs compare the highest returned score per donor count with the preceding row. The donors may differ. Only a completed run proves the best score within its specific filters and allowed owners. Restricted runs sample smaller owner pools, not every combination. Show spare and intermediate options with marginal gains. Scores measure the specified target in its squad after reservations. Direct swaps use donors’ saved targets and may break sets. Recheck the whole plan with compare_squads. Check replacements jointly with compare_loadouts and link preview_build. A stat target cannot establish team impact. A support objective scores capacity on activation or progress to a cap. Returned ties prefer fewer donors, then fewer changes. Check a teammate’s hits before borrowing.',
  }
}
