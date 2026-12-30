// Replay a recorded fight through the squad combat engine and compare every hit
// with what the game dealt. Read libs/zzz/docs/rotations.md before changing it.
// Usage, from the repo root after bundling:
//   node validate.mjs <setup> <log.json> [<from> <to> <excerpt.json>]
//   node validate.mjs <setup> <log.json> --actions <directory>
// The three optional arguments write the hits between two times in seconds as a
// test fixture. `--actions` also plays the fight from its button presses, with
// actions that record-actions.mjs learned from other fights.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import {
  hitShare,
  ms,
  mult,
  readCasts,
  readLog,
  readSwitches,
  skillKeys,
  skillRows,
} from './combat-log.mjs'
import { recordings } from './recordings.mjs'
import {
  formulaCatalog,
  loadFormulaSheets,
  own,
  replaySquadCombat,
  zzzCalculatorWithEntries,
} from './src'
import { actionKind } from './src/combat/agentActions'
import { enemyEvents, recordedEnemy } from './src/combat/enemy'
import { squadReplayer } from './src/combat/formulas'
import { kitFollowUps } from './src/combat/kitRules'
import { recordedEntries, recordedSquad } from './src/combat/testRecording'
import { timeEffects } from './src/combat/timeEffects'

const {
  positionals: [setupName, file, from, to, excerptFile],
  values: { actions: actionsDir },
} = parseArgs({
  allowPositionals: true,
  options: { actions: { type: 'string' } },
})
const setup = recordings[setupName]
assert(setup && file, `Pass one of ${Object.keys(recordings)} and its log`)
const { log, table } = readLog(file)
assert.equal(log.battle, setup.battle)
// The log puts a window's last hit on the tick that ends it. Replay windows
// exclude their end, so close them a millisecond later.
const closing = (seconds) => ms(seconds) + 1
const keyOf = Object.fromEntries(setup.squad.map((m) => [m.name, m.key]))
const members = setup.squad.map((m) => m.key)
const hits = table('hits').filter((h) => keyOf[h.attacker] && h.damage > 0)

// Hakushin's display rows give the formula that contains each skill ID.
const levels = {}
const rowsOf = Object.assign({}, ...members.map(skillRows))

// Read each skill level off the recorded multipliers. One level must fit all.
for (const h of hits) {
  const [row] = rowsOf[h.skill_id] ?? []
  if (!row || !h.hit_split || !h.scaling_value) continue
  const term = row.terms.find((t) => t.skillId === String(h.skill_id))
  const own = h.base_damage - (h.added_damage ?? 0)
  const recorded = own / h.scaling_value / h.hit_split
  const fits = Array.from({ length: 16 }, (_, i) => i + 1).filter(
    (level) => Math.abs(mult(term, level) / recorded - 1) < 1e-3
  )
  levels[row.key] ??= {}
  const known = levels[row.key][row.skill]
  const both = known ? known.filter((l) => fits.includes(l)) : fits
  assert(both.length, `No common ${row.skill} level for ${row.key} ${row.name}`)
  levels[row.key][row.skill] = both
}
const level = (key, skill) => levels[key]?.[skill]?.[0] ?? 12
console.log('skill levels', JSON.stringify(levels))

const statOf = {
  hp: ['hp', 1],
  atk: ['atk', 1],
  def: ['def', 1],
  impact: ['impact', 1],
  crit_: ['crit_rate_pct', 100],
  crit_dmg_: ['crit_dmg_pct', 100],
  pen_: ['pen_ratio_pct', 100],
  pen: ['pen', 1],
  anomMas: ['anomaly_mastery', 1],
  anomProf: ['anomaly_proficiency', 1],
  enerRegen: ['energy_regen', 1],
  laceration_dmg_: ['laceration_dmg_pct', 100],
}
await loadFormulaSheets(
  members,
  setup.squad.map((m) => m.wengine.key),
  [],
  [...new Set(setup.squad.flatMap((m) => Object.keys(m.sets)))]
)
const squad = {
  enemy: setup.enemy,
  held: setup.held,
  members: setup.squad.map(({ name: _, ...member }) => ({
    ...member,
    // Mindscapes 3 and 5 each add two levels in the calculator.
    skills: Object.fromEntries(
      Object.values(skillKeys).map((skill) => [
        skill,
        level(member.key, skill) -
          (member.mindscape >= 5 ? 4 : member.mindscape >= 3 ? 2 : 0),
      ])
    ),
  })),
}
// The Discs aren't recorded. Add what they must give to reach the stats that
// the game reported before the fight.
const bare = recordedSquad(squad, 'avg')
for (const member of squad.members) {
  const { name } = setup.squad.find(({ key }) => key === member.key)
  const start = log.startingStats.find((s) => s.member === name)
  const view = bare.withTag({
    src: member.key,
    dst: member.key,
    preset: 'preset0',
  })
  member.initial = Object.fromEntries(
    Object.entries(statOf).flatMap(([stat, [column, scale]]) =>
      start[column] != null && own.initial[stat]
        ? [[stat, start[column] / scale - view.compute(own.initial[stat]).val]]
        : []
    )
  )
}

// Recorded buff windows drive the settings that Companion would ask for.
const spans = table('buffSpans')
// Slowed time can put the last hits after the listed duration.
const end =
  Math.max(
    ms(log.durationSeconds),
    ...hits.map((h) => ms(h.time_s)),
    ...table('stunTimer').map((t) => ms(t.time_s))
  ) + 1000
const effects = setup.timed.flatMap((control) => {
  const { actor, sheet, condition, holder, stat, max = 1, grows } = control
  // One prefix, or one per level of a buff that logs each level by itself
  const buffs = [control.buff].flat()
  const found = spans.filter(
    (s) =>
      buffs.some((buff) => s.buff.startsWith(buff)) &&
      s.holder === holder &&
      (!stat || s.stat === stat)
  )
  // The rows with a stat are when it applied. Debuffs can lack them.
  const applied = found.filter((s) => s.stat)
  const windows = applied.length ? applied : found
  assert(windows.length, `No window of ${buffs}`)
  const intervals = windows.map((w) => ({
    level: buffs.findIndex((buff) => w.buff.startsWith(buff)) + 1,
    from: Math.max(0, ms(w.start_s)),
    to: w.end_s === null ? end : Math.min(end, closing(w.end_s)),
  }))
  const edges = [...new Set(intervals.flatMap(({ from, to }) => [from, to]))]
    .filter((edge) => edge <= end)
    .sort((a, b) => a - b)
  let chain = 0
  return edges.slice(0, -1).flatMap((from, i) => {
    const live = intervals.filter((w) => w.from <= from && w.to > from)
    // Most buffs log one window per stack. The others log a new one for each
    // change of a single, growing value.
    chain = live.length ? chain : 0
    if (live.some((w) => w.from === from)) chain++
    const active =
      buffs.length > 1
        ? Math.max(0, ...live.map((w) => w.level)) - (control.fromZero ? 1 : 0)
        : grows && live.length
          ? chain
          : live.length
    const value =
      active > 0 && control.value ? control.value : Math.min(max, active)
    return value > 0
      ? [
          {
            type: 'effect',
            atMs: from,
            durationMs: edges[i + 1] - from,
            actor,
            sheet,
            condition,
            value,
          },
        ]
      : []
  })
})
const stuns = []
for (const { event, time_s } of table('stunTimer')) {
  if (event === 'start') stuns.push({ type: 'stun', atMs: ms(time_s) })
  if (event === 'end')
    stuns.at(-1).durationMs = closing(time_s) - stuns.at(-1).atMs
}

const skipped = {}
const schedule = hits.flatMap((h) => {
  const owner = keyOf[h.attacker]
  const skip = (why) => {
    const group = `${h.attacker} · ${h.ability} · ${why}`
    skipped[group] = (skipped[group] ?? 0) + h.damage
    return []
  }
  if (h.time_s < 0) return skip('before the timer')
  const anomaly = h.skill_id === 'anomaly'
  const custom = (anomaly ? setup.anomalies : setup.rows)?.[
    anomaly ? h.ability : h.skill_id
  ]
  const rows = rowsOf[h.skill_id]
  if (!custom && !rows) return skip('no formula')
  const name = custom ?? rows[0].name
  let share = h.hit_split || 1
  if (!custom) {
    share = hitShare(
      rows[0],
      h.skill_id,
      h.hit_split,
      level(owner, rows[0].skill)
    )
  }
  const dim = Object.keys(formulaCatalog[owner][name].dims).find((d) =>
    /Dmg$/.test(d)
  )
  return [
    {
      recorded: h,
      anomaly,
      event: {
        type: 'hit',
        atMs: ms(h.time_s),
        owner,
        share,
        formula: { sheet: owner, name, dim },
      },
    },
  ]
})
// The recorded state applies to the hit itself, so buffs start before it and
// Stun starts after the hit that causes it.
const rank = (e) => ({ effect: 0, stun: 2 })[e.type] ?? 1
const events = [...effects, ...schedule.map((s) => s.event), ...stuns]
  .map((event, i) => ({ event, i }))
  .sort(
    (a, b) =>
      a.event.atMs - b.event.atMs || rank(a.event) - rank(b.event) || a.i - b.i
  )
  .map((x) => x.event)

const started = performance.now()
const byMode = Object.fromEntries(
  ['nonCrit', 'crit', ...(setup.laceration ? ['doubleCrit'] : [])].map(
    (mode) => {
      const result = replaySquadCombat(recordedSquad(squad, mode), {
        active: members[0],
        durationMs: end,
        events,
      })
      assert(!result.failure, JSON.stringify(result.failure))
      return [mode, new Map(result.ledger.map((r) => [r.event, r]))]
    }
  )
)
console.log(
  `replayed ${events.length} events in`,
  Math.round(performance.now() - started),
  'ms'
)

// A Sharp hit can crit twice, which the log calls Laceration. It gives the
// multiplier of one that crits once without marking the hit.
const critOf = (h) =>
  h.crit === 'Laceration'
    ? 'doubleCrit'
    : h.crit === 'Yes' || h.laceration_multiplier > 1
      ? 'crit'
      : 'nonCrit'
const groups = {}
let recordedTotal = 0
let predictedTotal = 0
const errors = []
for (const { recorded: h, anomaly, event } of schedule) {
  const mode = critOf(h)
  const row = byMode[mode].get(event)
  const error = row.hit.damage / h.damage - 1
  if (!anomaly) {
    recordedTotal += h.damage
    predictedTotal += row.hit.damage
    errors.push(error)
  }
  const g = (groups[`${h.attacker} · ${h.ability}`] ??= {
    hits: 0,
    recorded: 0,
    predicted: 0,
    worst: 0,
  })
  g.hits++
  g.recorded += h.damage
  g.predicted += row.hit.damage
  if (Math.abs(error) > Math.abs(g.worst)) {
    g.worst = error
    g.at = h.time_s
  }
  if (h.daze > 0 && row.hit.daze) {
    g.daze = (g.daze ?? 0) + h.daze
    g.dazePredicted = (g.dazePredicted ?? 0) + row.hit.daze
  }
}
const pct = (x) => `${(100 * x).toFixed(2)}%`
console.table(
  Object.fromEntries(
    Object.entries(groups)
      .sort((a, b) => b[1].recorded - a[1].recorded)
      .map(([name, g]) => [
        name.slice(0, 70),
        {
          hits: g.hits,
          recorded: g.recorded,
          error: pct(g.predicted / g.recorded - 1),
          worst: pct(g.worst),
          at: g.at,
          daze: g.daze ? pct(g.dazePredicted / g.daze - 1) : '',
        },
      ])
  )
)
const within = (limit) =>
  errors.filter((error) => Math.abs(error) <= limit).length / errors.length
const all = hits.reduce((sum, h) => sum + h.damage, 0)
console.log({
  directHits: errors.length,
  shareOfSquadDamage: pct(recordedTotal / all),
  recorded: recordedTotal,
  predicted: Math.round(predictedTotal),
  error: pct(predictedTotal / recordedTotal - 1),
  within01: pct(within(0.001)),
  within1: pct(within(0.01)),
})
console.log('not replayed', skipped)

if (excerptFile) {
  const [start, stop] = [from, to].map((s) => ms(Number(s)))
  const recorded = new Map(
    schedule
      .filter(({ anomaly }) => !anomaly)
      .map(({ event, recorded }) => [event, recorded])
  )
  // Keep the windows that reach into the excerpt, from its start at the latest.
  const kept = events.flatMap((event) => {
    const { atMs, durationMs } = event
    if (atMs >= stop) return []
    if (atMs >= start)
      return durationMs || recorded.has(event)
        ? [{ event, moved: { ...event, atMs: atMs - start } }]
        : []
    return durationMs && atMs + durationMs > start
      ? [
          {
            event,
            moved: { ...event, atMs: 0, durationMs: atMs + durationMs - start },
          },
        ]
      : []
  })
  const excerpt = {
    source: setup.source,
    fromMs: start,
    squad,
    durationMs: stop - start,
    events: kept.map(({ moved }) => moved),
    hits: kept.flatMap(({ event }, index) => {
      const h = recorded.get(event)
      return h ? [{ index, crit: critOf(h), damage: h.damage }] : []
    }),
  }
  writeFileSync(excerptFile, `${JSON.stringify(excerpt, null, 2)}\n`)
  console.log(`wrote ${excerpt.hits.length} hits to ${excerptFile}`)
}

/**
 * Play the recorded button presses with learned actions, and time every effect
 * with a rule. Anomalies and Stuns still come from the log.
 */
function playPresses() {
  const learned = Object.fromEntries(
    members.map((key) => [
      key,
      JSON.parse(readFileSync(join(actionsDir, `${key}_gen.json`), 'utf8')),
    ])
  )
  const { casts, stuns: recordedStuns } = readCasts(file)
  const swaps = readSwitches(table)
    .filter((s) => keyOf[s.member])
    .map((s) => ({ atMs: ms(s.time_s), to: keyOf[s.member] }))
  const active = swaps.findLast((s) => s.atMs <= 0)?.to ?? members[0]
  const items = []
  let on = active
  for (const { atMs, to } of swaps.filter((s) => s.atMs > 0)) {
    if (to !== on) items.push({ event: { type: 'swap', atMs, to } })
    on = to
  }
  const activeAt = (atMs) =>
    items.findLast((i) => i.event.type === 'swap' && i.event.atMs <= atMs)
      ?.event.to ?? active
  const swapItems = items.length
  const unknown = new Set()
  for (const [origin, cast] of casts.entries()) {
    const { key, action: name, at, lasts, byPlayer } = cast
    const action = learned[key]?.actions[name]
    if (!action) {
      // The background covers what members mostly do by themselves.
      if (byPlayer && cast.hits.length) unknown.add(`${key}.${name}`)
      continue
    }
    const atMs = ms(at)
    if (activeAt(atMs) === key)
      items.push({
        origin,
        event: {
          type: 'action',
          atMs,
          actor: key,
          key: name,
          kind: actionKind(name),
        },
      })
    const length = lasts === undefined ? undefined : ms(lasts)
    for (const hit of action.hits) {
      const { atMs: after, formula, share, heavy, whileActing } = hit
      const hitMs = after.ms ?? after
      if (whileActing && hitMs > (length ?? end)) continue
      const dim = Object.keys(formulaCatalog[key][formula].dims).find((d) =>
        /Dmg$/.test(d)
      )
      items.push({
        origin,
        event: {
          type: 'hit',
          atMs: atMs + hitMs,
          owner: key,
          share,
          heavy,
          formula: { sheet: key, name: formula, dim },
        },
      })
    }
  }
  assert(items.length > swapItems, 'No recorded button presses')
  /** The steady hits of units, which depend on the Stuns */
  const streams = (windows) => {
    const items = []
    for (const key of members)
      for (const stream of learned[key]?.background ?? []) {
        const { formula: name, share, heavy, everyMs, stunned } = stream
        const dim = Object.keys(formulaCatalog[key][name].dims).find((d) =>
          /Dmg$/.test(d)
        )
        for (
          let atMs = everyMs;
          atMs < ms(log.durationSeconds);
          atMs += everyMs
        )
          if (
            stunned ===
            windows.some((w) => ms(w.from) <= atMs && atMs < ms(w.to))
          )
            items.push({
              event: {
                type: 'hit',
                atMs,
                owner: key,
                share,
                heavy,
                automatic: true,
                formula: { sheet: key, name, dim },
              },
            })
      }
    return items
  }
  const anomalies = []
  // An Anomaly goes on while its ticks do.
  const attributes = {
    Burn: 'fire',
    Corruption: 'ether',
    Assault: 'physical',
  }
  for (const [ability, attribute] of Object.entries(attributes)) {
    let last
    for (const { recorded: h, event } of schedule) {
      if (h.skill_id !== 'anomaly' || h.ability !== ability) continue
      anomalies.push({ event })
      if (last && ability !== 'Assault' && event.atMs - last.until < 700) {
        last.until = event.atMs
        last.event.durationMs = event.atMs + 500 - last.event.atMs
        continue
      }
      last = {
        until: event.atMs,
        event: {
          type: 'anomaly',
          atMs: event.atMs,
          actor: event.owner,
          attribute,
          durationMs: 10000,
        },
      }
      anomalies.push({ event: last.event })
    }
  }

  const replayer = squadReplayer(
    recordedEntries(squad, 'avg'),
    zzzCalculatorWithEntries
  )
  const rules = replayer.conditions().filter((c) => c.rule)
  // Settings without a rule keep their recorded times.
  const idOf = ({ actor, sheet = actor, condition }) =>
    `${actor}:${sheet}:${condition}`
  const ruled = new Set(rules.map(idOf))
  const others = effects.filter((e) => !ruled.has(idOf(e)))
  function play(windows, caused) {
    const inTime = [...items, ...streams(windows), ...caused]
      .filter(({ event }) => event.atMs >= 0 && event.atMs < end)
      .sort((a, b) => a.event.atMs - b.event.atMs)
    const timed = timeEffects(
      { active, durationMs: end, events: inTime.map((i) => i.event) },
      inTime.map((i) => i.origin),
      rules,
      kitFollowUps
    )
    const result = replayer.replay(
      {
        ...timed.trial,
        events: [...others, ...timed.trial.events].sort(
          (a, b) => a.atMs - b.atMs
        ),
      },
      rules
    )
    assert(!result.failure, JSON.stringify(result.failure))
    return { timed, result }
  }
  const { timed, result: played } = play(recordedStuns, [
    ...anomalies,
    ...stuns.map((event) => ({ event })),
  ])
  // The same average critical hits, but with every recorded hit and effect
  const known = replayer.replay({ active: members[0], durationMs: end, events })
  assert(!known.failure, JSON.stringify(known.failure))

  const direct = (result, key) =>
    result.breakdown
      .filter((r) => r.owner === key && r.formula.dim !== 'anomalyDmg')
      .reduce((sum, r) => sum + r.damage, 0)
  const rows = Object.fromEntries(
    members.map((key) => [key, [direct(known, key), direct(played, key)]])
  )
  rows.squad = [0, 1].map((i) =>
    members.reduce((sum, key) => sum + rows[key][i], 0)
  )
  console.log('\nplayed from the button presses')
  if (unknown.size) console.log('no recording of', [...unknown])
  console.table(
    Object.fromEntries(
      Object.entries(rows).map(([key, [recorded, presses]]) => [
        key,
        {
          'recorded hits': Math.round(recorded),
          'button presses': Math.round(presses),
          error: pct(presses / recorded - 1),
        },
      ])
    )
  )
  const byRow = {}
  for (const [i, result] of [known, played].entries())
    for (const { owner, formula, damage, count } of result.breakdown) {
      const row = (byRow[`${owner} ${formula.name}`] ??= [0, 0, 0, 0])
      row[i] += damage
      row[i + 2] += count
    }
  // Daze and buildup have no crits, so they test the formulas on their own.
  // The game counts no Daze during a Stun.
  const added = (result, kind) =>
    result.ledger.reduce(
      (sum, { hit, stunned }) =>
        sum + (kind === 'daze' && stunned ? 0 : (hit?.[kind] ?? 0)),
      0
    )
  const logged = (column) =>
    schedule.reduce((sum, { recorded }) => sum + (recorded[column] ?? 0), 0)
  console.log('of the recorded hits', {
    daze: pct(added(known, 'daze') / logged('daze') - 1),
    buildup: pct(
      (100 * added(known, 'buildup')) / logged('anomaly_buildup') - 1
    ),
  })
  console.log('largest differences between rows')
  console.table(
    Object.fromEntries(
      Object.entries(byRow)
        .sort(
          (a, b) => Math.abs(b[1][1] - b[1][0]) - Math.abs(a[1][1] - a[1][0])
        )
        .slice(0, 8)
        .map(([name, [recorded, presses, times, played]]) => [
          name,
          {
            'recorded hits': Math.round(recorded),
            'button presses': Math.round(presses),
            rows: `${times.toFixed(1)} → ${played.toFixed(1)}`,
          },
        ])
    )
  )
  // Average stacks over the fight
  const average = (list, id) =>
    list
      .filter((e) => e.type === 'effect' && idOf(e) === id)
      .reduce(
        (sum, e) => sum + e.value * Math.min(e.durationMs, end - e.atMs),
        0
      ) / end
  console.table(
    Object.fromEntries(
      [...new Set([...ruled, ...effects.map(idOf)])].map((id) => [
        id,
        {
          recorded: average(effects, id).toFixed(3),
          rule: ruled.has(id) ? average(timed.trial.events, id).toFixed(3) : '',
        },
      ])
    )
  )

  // Now without the recorded Stuns and Anomalies
  let caused = []
  let predicted
  for (let pass = 1; ; pass++) {
    const windows = caused.flatMap(({ type, atMs, durationMs }) =>
      type === 'stun'
        ? [{ from: atMs / 1000, to: (atMs + durationMs) / 1000 }]
        : []
    )
    predicted = play(
      windows,
      caused.map((event) => ({ event }))
    ).result
    const next = enemyEvents(predicted.ledger, recordedEnemy)
    const settled = JSON.stringify(next) === JSON.stringify(caused)
    if (settled || pass === 12) {
      console.log('\nwith the enemy worked out from the hits', {
        pass,
        settled,
      })
      break
    }
    caused = next
  }
  const at = (list) => list.map((ms_) => Math.round(ms_ / 1000)).join(' ')
  console.log('Stuns recorded', at(recordedStuns.map((w) => ms(w.from))))
  console.log(
    'Stuns predicted',
    at(caused.filter((e) => e.type === 'stun').map((e) => e.atMs))
  )
  const settles = table('hits').filter(
    (h) => h.time_s >= 0 && h.ability === 'Disorder' && h.disorder_ratio === 1
  )
  const count = (list) => {
    const counts = {}
    for (const key of list) counts[key] = (counts[key] ?? 0) + 1
    return counts
  }
  console.log(
    'Anomalies recorded',
    count(
      anomalies.flatMap(({ event: e }) =>
        e.type === 'anomaly' ? [e.attribute] : []
      )
    ),
    'Disorders',
    count(settles.map((h) => h.element))
  )
  console.log(
    'Anomalies predicted',
    count(caused.flatMap((e) => (e.type === 'anomaly' ? [e.attribute] : []))),
    'Disorders',
    count(
      caused.flatMap((e) =>
        e.elapsedMs === undefined || e.share < 0.5 ? [] : [e.formula.name]
      )
    )
  )
  const abnormal = (result) =>
    result.breakdown
      .filter((r) => r.formula.dim === 'anomalyDmg')
      .reduce((sum, r) => sum + r.damage, 0)
  const total = members.reduce((sum, key) => sum + direct(predicted, key), 0)
  const dealt = table('hits').filter(
    (h) =>
      h.time_s >= 0 &&
      (['Burn', 'Corruption', 'Assault', 'Shock', 'Shatter'].includes(
        h.ability
      ) ||
        settles.some((d) => d.time_s === h.time_s && d.damage === h.damage))
  )
  const recordedAbnormal = dealt.reduce((sum, h) => sum + h.damage, 0)
  console.table({
    direct: {
      recorded: Math.round(rows.squad[0]),
      predicted: Math.round(total),
      error: pct(total / rows.squad[0] - 1),
    },
    'Anomaly and Disorder': {
      recorded: Math.round(recordedAbnormal),
      predicted: Math.round(abnormal(predicted)),
      error: pct(abnormal(predicted) / recordedAbnormal - 1),
    },
  })
}
if (actionsDir) playPresses()
