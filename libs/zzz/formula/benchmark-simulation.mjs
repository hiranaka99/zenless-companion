// Play every recorded fight from its button presses and compare the damage of
// the squad with what the game dealt. Read libs/zzz/docs/simulation-benchmark.md
// before changing it.
// Usage, from the repo root after bundling:
//   node benchmark.mjs <logs> [--out <file>] [--compare <file>] [--only <text>]
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism, freemem } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import {
  median,
  ms,
  quantile,
  readHabits,
  readLog,
  skillRows,
} from './combat-log.mjs'
import { learn, readFights } from './learn-actions.mjs'
import { playAgainst, pressPlayer, readPresses } from './play-recording.mjs'
import { completeSetup, readSetup } from './recorded-setup.mjs'
import {
  getConditional,
  loadFormulaSheets,
  zzzCalculatorWithEntries,
} from './src'
import { availableActions } from './src/combat/availableActions'
import { rowOfBuild } from './src/combat/damageRef'
import { isAnomalyHit, recordedEnemy } from './src/combat/enemy'
import { squadReplayer } from './src/combat/formulas'
import { recordedEntries } from './src/combat/testRecording'

const sum = (values) => values.reduce((a, b) => a + b, 0)
const total = (byKey) => sum(Object.values(byKey))
const byMember = (keys, get) =>
  Object.fromEntries(keys.map((key) => [key, get(key)]))

/** Damage that a hit deals on average, whether it was critical or not */
function averageDamage(h) {
  // The log keeps the CRIT Rate of the Agent when the hit is sure to crit.
  const rate = h.other_modifiers?.includes('DefinitelyCritical=1')
    ? 1
    : (h.crit_rate_pct ?? 0) / 100
  const clamp = (value) => Math.min(1, Math.max(0, value))
  // Sharp hits can crit twice, which the log calls Laceration.
  const sharp = h.laceration_multiplier > 1
  const factor = sharp ? h.laceration_multiplier : h.crit_multiplier
  if (!factor || isAnomaly(h)) return h.damage
  const crits = h.crit === 'Laceration' ? 2 : h.crit === 'Yes' || sharp ? 1 : 0
  const average =
    (1 + clamp(rate) * (factor - 1)) *
    (sharp ? 1 + clamp(rate - 1) * (factor - 1) : 1)
  return (h.damage / factor ** crits) * average
}

/** Sunbringer deals a part of the damage of earlier hits again. */
const isEmberburst = (h) => h.ability?.startsWith('Attack VoidBlood')
/** Damage that other hits cause */
const isAnomaly = (h) => h.skill_id === 'anomaly' || isEmberburst(h)
/**
 * Attacks without a formula row, by what the log calls them. They are the
 * Mindscape 6 of Harumasa, Dialyn and Norma, and Nekomata's claws.
 */
const missingAttacks = {
  Harumasa: 'Attack Talent06',
  Dialyn: 'Core Passive: Five-Star Service Hotline',
  Norma: 'Attack Talent 04',
  Nekomata: 'Core Passive: Stealthy Paws',
}
/** Damage that the simulation can't produce yet, as in notSimulated.ts */
const isMissing = (h, key) =>
  !isAnomaly(h) &&
  key in missingAttacks &&
  h.ability.startsWith(missingAttacks[key])

/** The highest setting of a condition */
function highest({ actor, sheet, condition }) {
  const { type, list, max = 1 } = getConditional(sheet, condition)
  return [
    sheet,
    actor,
    condition,
    type === 'list' ? list.length : type === 'num' ? max : 1,
  ]
}

async function playFight({ file, run, learned, habits }) {
  const setup = readSetup(file)
  if (setup.problems.length) return { run, problems: setup.problems }
  const { keyOf, squad, assumed, bangboo } = setup
  const enemy = { ...recordedEnemy, bangboo }
  const { members } = squad
  const keys = members.map((m) => m.key)
  await loadFormulaSheets(
    keys,
    members.map((m) => m.wengine.key),
    squad.bangboo ? [squad.bangboo] : [],
    [...new Set(members.flatMap((m) => Object.keys(m.sets)))]
  )
  const problems = completeSetup(setup)
  for (const key of keys)
    if (!learned[key]) problems.push(`no other fight of ${key}`)
  if (problems.length) return { run, problems }

  const { log, table } = readLog(file)
  const hits = table('hits').filter(
    (h) => keyOf[h.attacker] && h.damage > 0 && h.time_s >= 0
  )
  const end = Math.max(
    ms(log.durationSeconds),
    ...hits.map((h) => ms(h.time_s) + 1)
  )
  const replayerOf = (squad) =>
    squadReplayer(recordedEntries(squad, 'avg'), zzzCalculatorWithEntries)
  const replayer = replayerOf(squad)
  const untimed = replayer.conditions().filter((c) => !c.rule)
  const rowOf = (key, row) => rowOfBuild(key, row, replayer.available)
  const fight = { file, log, table, keyOf, end, rowOf, habits }
  const presses = readPresses({
    ...fight,
    learned: byMember(
      keys,
      (key) => availableActions(learned[key], (row) => rowOf(key, row)).actions
    ),
    played: learned,
  })
  if (presses.isEmpty) return { run, problems: ['no button presses'] }

  const damageOf = ({ result }, wanted = () => true) =>
    byMember(keys, (key) =>
      sum(
        result.breakdown
          .filter((r) => r.owner === key && wanted(r))
          .map((r) => r.damage)
      )
    )
  const isDirect = (r) => !isAnomalyHit(r.formula)
  const recordedOf = (wanted) =>
    byMember(keys, (key) =>
      sum(
        hits
          .filter((h) => keyOf[h.attacker] === key && wanted(h, key))
          .map(averageDamage)
      )
    )
  const play = pressPlayer({ replayer, presses, end, bangboo })
  const alone = playAgainst(play, enemy)
  const withStuns = playAgainst(play, enemy, presses.stuns)

  // Only the effects can go wrong with the recorded hits and Stuns.
  const recordedPresses = readPresses({ ...fight, played: learned })
  const withHits = (replayer) =>
    playAgainst(
      pressPlayer({ replayer, presses: recordedPresses, end, bangboo }),
      enemy,
      presses.stuns
    )
  const held = untimed.length
    ? replayerOf({
        ...squad,
        held: [...squad.held, ...untimed.map(highest)],
      })
    : replayer

  const recorded = recordedOf(() => true)
  /** Moves that the build lacks in Companion, by their part of the damage */
  const unavailable = {}
  const rowsOf = Object.assign({}, ...keys.map(skillRows))
  for (const h of hits) {
    const [row] = rowsOf[h.skill_id] ?? []
    if (!row || rowOf(row.key, row.name)) continue
    const name = `${row.key}.${row.name}`
    unavailable[name] =
      (unavailable[name] ?? 0) + averageDamage(h) / total(recorded)
  }
  return {
    run,
    seconds: end / 1000,
    assumed,
    squad: keys,
    bangboo,
    builds: members.map(({ key, mindscape, potential, wengine, sets }) => ({
      key,
      mindscape,
      potential,
      wengine,
      sets,
    })),
    recorded,
    missing: recordedOf(isMissing),
    simulated: damageOf(alone),
    withStuns: damageOf(withStuns),
    held: damageOf(
      playAgainst(pressPlayer({ replayer: held, presses, end, bangboo }), enemy)
    ),
    /** Neither Anomalies nor missing damage, to tell where errors come from */
    direct: {
      recorded: recordedOf((h, key) => !isAnomaly(h) && !isMissing(h, key)),
      withHits: damageOf(withHits(replayer), isDirect),
      withHitsHeld: damageOf(withHits(held), isDirect),
      withStuns: damageOf(withStuns, isDirect),
      simulated: damageOf(alone, isDirect),
    },
    /** When they started, in seconds */
    stuns: {
      recorded: presses.stuns.map((s) => s.from),
      simulated: alone.caused.flatMap((e) =>
        e.type === 'stun' ? [e.atMs / 1000] : []
      ),
    },
    settled: alone.settled,
    unknown: presses.unknown,
    unavailable,
    untimed: untimed.map((c) => `${c.sheet}.${c.condition}`),
  }
}

function runAll(tasks, taskOf) {
  // Every worker holds the formulas of a squad, so memory is the limit.
  const count = Math.max(
    1,
    Math.min(
      6,
      tasks.length,
      availableParallelism() - 2,
      Math.floor(freemem() / 7e8)
    )
  )
  const results = []
  let next = 0
  return new Promise((resolve, reject) => {
    for (let i = 0; i < count; i++) {
      const worker = new Worker(fileURLToPath(import.meta.url), {
        resourceLimits: { maxOldGenerationSizeMb: 1500 },
      })
      const feed = () => {
        if (next < tasks.length) worker.postMessage(taskOf(tasks[next++]))
        else worker.terminate()
      }
      worker.on('error', reject)
      worker.on('message', (result) => {
        results.push(result)
        if (results.length === tasks.length)
          resolve(results.sort((a, b) => (a.run < b.run ? -1 : 1)))
        feed()
      })
      feed()
    }
  })
}

const isComplete = (f) => total(f.missing) < 0.02 * total(f.recorded)

/**
 * How often the simulation finds the stronger of two squads, by how far apart it
 * puts them. Each fight has its own player and builds.
 */
function ranking(fights) {
  const gaps = [1, 1.25, 1.5, 2]
  const found = gaps.map((from) => ({ from, pairs: 0, right: 0 }))
  const per = (f, kind) => total(f[kind]) / f.seconds
  for (const [i, a] of fights.entries())
    for (const b of fights.slice(i + 1)) {
      if (a.squad.every((key) => b.squad.includes(key))) continue
      const simulated = per(a, 'simulated') / per(b, 'simulated')
      const group = found.findLast(
        ({ from }) => Math.max(simulated, 1 / simulated) >= from
      )
      group.pairs++
      if (simulated > 1 === per(a, 'recorded') > per(b, 'recorded'))
        group.right++
    }
  return found
}

function spread(fights, kind) {
  if (!fights.length) return { fights: 0 }
  const errors = fights
    .map((f) => total(f[kind]) / total(f.recorded) - 1)
    .sort((a, b) => a - b)
  const within = (limit) =>
    errors.filter((e) => Math.abs(e) <= limit).length / errors.length
  return {
    fights: errors.length,
    typicalError: median(errors.map(Math.abs)),
    median: median(errors),
    lowest10: quantile(errors, 0.1),
    highest10: quantile(errors, 0.9),
    within10: within(0.1),
    within25: within(0.25),
  }
}

function summary(fights) {
  const agents = {}
  for (const { squad, recorded, missing, simulated, direct } of fights)
    for (const key of squad) {
      const change = (after, before) =>
        before[key] ? after[key] / before[key] - 1 : 0
      /** Anomalies and Disorders of the types that are simulated */
      const anomalies = recorded[key] - direct.recorded[key] - missing[key]
      agents[key] ??= []
      agents[key].push({
        error: change(simulated, recorded),
        missing: missing[key] / recorded[key],
        share: recorded[key] / total(recorded),
        anomalyShare: anomalies / recorded[key],
        anomalies:
          anomalies > 0
            ? (simulated[key] - direct.simulated[key]) / anomalies - 1
            : 0,
        effects: change(direct.withHits, direct.recorded),
        effectsHeld: change(direct.withHitsHeld, direct.recorded),
        actions: change(direct.withStuns, direct.withHits),
        stuns: change(direct.simulated, direct.withStuns),
      })
    }
  const middle = (list) => ({
    fights: list.length,
    ...Object.fromEntries(
      Object.keys(list[0]).map((name) => [
        name,
        median(list.map((x) => x[name])),
      ])
    ),
  })
  return {
    all: spread(fights, 'simulated'),
    withStuns: spread(fights, 'withStuns'),
    held: spread(fights, 'held'),
    withoutMissingTypes: spread(fights.filter(isComplete), 'simulated'),
    ranking: ranking(fights.filter(isComplete)),
    rankingWithMissingTypes: ranking(fights.filter((f) => !isComplete(f))),
    sameStuns:
      fights.filter((f) => f.stuns.recorded.length === f.stuns.simulated.length)
        .length / fights.length,
    agents: Object.fromEntries(
      Object.keys(agents)
        .sort()
        .map((key) => [key, middle(agents[key])])
    ),
  }
}

const part = (x) => (Number.isFinite(x) ? `${(100 * x).toFixed(1)}%` : '')
const pct = (x) => (x > 0 ? `+${part(x)}` : part(x))

function print(report, before) {
  const { fights, agents } = report
  const left = {}
  for (const { problems } of fights)
    if (problems) left[problems[0]] = (left[problems[0]] ?? 0) + 1
  console.log('left out', left)
  const rows = {}
  for (const [name, title] of [
    ['all', 'all'],
    ['withStuns', 'with the recorded Stuns'],
    ['held', 'effects without a rule at their highest'],
    ['withoutMissingTypes', 'without missing damage'],
  ])
    for (const [from, note] of [
      [before, ', before'],
      [report, ''],
    ]) {
      const s = from?.[name]
      if (!s?.fights) continue
      rows[`${title}${note}`] = {
        fights: s.fights,
        'typical error': part(s.typicalError),
        median: pct(s.median),
        '10th to 90th': `${pct(s.lowest10)} to ${pct(s.highest10)}`,
        'within 10%': part(s.within10),
        'within 25%': part(s.within25),
      }
    }
  console.table(rows)
  const right = ({ pairs, right }) => `${part(right / pairs)} of ${pairs}`
  const groups = [
    ['ranking', 'nothing missing'],
    ['rankingWithMissingTypes', 'both miss some'],
  ].flatMap(([name, title]) => [
    ...(before ? [[before[name], `${title}, before`]] : []),
    [report[name], title],
  ])
  console.log('finds the stronger squad, by how far apart it puts them')
  console.table(
    Object.fromEntries(
      groups.map(([list, title]) => [
        title,
        Object.fromEntries(list.map((g) => [`from ${g.from}x`, right(g)])),
      ])
    )
  )
  console.log(
    'same number of Stuns',
    ...(before ? [part(before.sameStuns), 'before,'] : []),
    part(report.sameStuns)
  )
  const compared = Object.entries(agents).sort(
    (a, b) => Math.abs(b[1].error) - Math.abs(a[1].error)
  )
  console.table(
    Object.fromEntries(
      compared.map(([key, a]) => [
        key,
        {
          fights: a.fights,
          'of squad': part(a.share),
          ...(before && { before: pct(before.agents[key]?.error) }),
          error: pct(a.error),
          missing: part(a.missing),
          // Few hits of a small part say nothing.
          Anomalies: a.anomalyShare > 0.05 ? pct(a.anomalies) : '',
          effects: pct(a.effects),
          'at highest': pct(a.effectsHeld),
          actions: pct(a.actions),
          Stuns: pct(a.stuns),
        },
      ])
    )
  )
  const lacking = {}
  for (const { unavailable = {} } of fights)
    for (const [name, share] of Object.entries(unavailable))
      if (share > 0.01)
        lacking[name] = part(
          Math.max(share, Number.parseFloat(lacking[name] ?? 0) / 100)
        )
  if (Object.keys(lacking).length)
    console.log(
      'moves that the builds lack, by their part of the squad',
      lacking
    )
}

async function main() {
  const {
    positionals: [logs],
    values: { out, compare, only = '' },
  } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string' },
      compare: { type: 'string' },
      only: { type: 'string' },
    },
  })
  assert(logs, 'Pass the directory with the logs')
  const habits = readHabits(logs)
  const fightsOf = readFights(logs, undefined, habits)
  const runs = readdirSync(logs)
    .filter((f) => f.endsWith('.json') && f.includes(only))
    .map((f) => f.slice(0, -'.json'.length))
  // Learned from all other fights, when a worker needs them
  const taskOf = (run) => ({
    run,
    file: join(logs, `${run}.json`),
    habits,
    learned: Object.fromEntries(
      Object.entries(fightsOf).flatMap(([key, fights]) => {
        const others = fights.filter((f) => f.run !== run)
        return others.length && others.length < fights.length
          ? [[key, learn(key, others)]]
          : []
      })
    ),
  })
  const fights = await runAll(runs, taskOf)
  const report = { ...summary(fights.filter((f) => !f.problems)), fights }
  if (out) writeFileSync(out, `${JSON.stringify(report, null, 1)}\n`)
  print(report, compare && JSON.parse(readFileSync(compare, 'utf8')))
}

// Last, once everything above exists
if (isMainThread) await main()
else
  parentPort.on('message', async (task) => {
    try {
      parentPort.postMessage(await playFight(task))
    } catch (error) {
      parentPort.postMessage({ run: task.run, problems: [error.message] })
    }
  })
