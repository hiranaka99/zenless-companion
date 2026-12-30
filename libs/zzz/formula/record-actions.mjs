// Learn how each action plays out from recorded fights: when its hits land,
// what they are part of, and when the next input works. Read
// libs/zzz/docs/agent-actions.md before changing it.
// Usage, from the repo root after bundling:
//   node record-actions.mjs <logs> [<out> [<run id>]]
// <logs> holds one <run id>.json per fight. Without <out> it only reports how
// well the actions predict fights that they were not learned from. The last
// argument leaves a fight out, to test the actions on it.
import assert from 'node:assert/strict'
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  groupBy,
  median,
  ms,
  mult,
  quantile,
  readCasts,
  skillRows,
} from './combat-log.mjs'

const [logs, out, without] = process.argv.slice(2)
assert(logs, 'Pass the directory with the logs')
const site = 'https://assets.analytics.moe/runs/'

/** The median, and the range that holds the middle 80% */
function timing(seconds) {
  const sorted = [...seconds].sort((a, b) => a - b)
  const [min, mid, max] = [0.1, 0.5, 0.9].map((q) =>
    Math.max(0, ms(quantile(sorted, q)))
  )
  return min === max ? mid : { ms: mid, min, max }
}

const round = (value) => Number(value.toPrecision(5))
/** What a skill gives per hit. The raw values are ten thousandths. */
function gains(key, { skillId, split, sharpness }) {
  const { data } = skillRows(key)[skillId][0].terms.find(
    (t) => t.skillId === String(skillId)
  )
  return Object.fromEntries(
    [
      ['energy', (data.SpRecovery / 10000) * split],
      ['decibels', (data.FeverRecovery / 10000) * split],
      ['adrenaline', (data.RpRecovery / 10000) * split],
      // Not in the game data that we have, so this is what the fights gave.
      ['sharpness', sharpness],
    ].flatMap(([name, value]) => (value > 0 ? [[name, round(value)]] : []))
  )
}

const mostlyHeavy = (hits) =>
  hits.filter((h) => h.heavy).length > hits.length / 2

const total = (hits) => hits.reduce((sum, h) => sum + h.power, 0)
const mid = (time) => time.ms ?? time
/** Two frames */
const SLACK = 34

const costRow = /^(Energy|Adrenaline|Sharpness) Cost$/
/** What an action costs, and whether that varies */
function costsOf(key, casts) {
  const { action, skillId } = casts[0]
  // Kits have Ultimates that cost something else, or nothing. Dialyn makes up to
  // half of the others free.
  if (action.startsWith('Ultimate'))
    return casts.filter((c) => c.paidDecibels).length >= casts.length / 4
      ? { costs: { decibels: 3000 } }
      : {}
  const ability = skillRows(key)[skillId]?.[0].ability
  const listed = (ability?.Param ?? []).filter((p) => /Cost/.test(p.Name))
  if (listed.length === 1) {
    const [{ Name, Desc }] = listed
    const name = costRow.exec(Name)?.[1]
    const amount = Number(Desc)
    if (
      casts.filter((c) => c.spent[name]?.includes(amount)).length >=
      casts.length / 2
    )
      return { costs: { [name.toLowerCase()]: amount } }
  }
  // Costs per second or in stages aren't a single payment. Take the usual one.
  for (const name of ['Energy', 'Adrenaline', 'Sharpness']) {
    const paid = casts.flatMap((c) =>
      c.spent[name] ? [c.spent[name].reduce((sum, v) => sum + v, 0)] : []
    )
    if (paid.length < casts.length / 2 || paid.length < 3) continue
    const amount = median(paid)
    const same = paid.filter((v) => Math.abs(v - amount) < 1).length
    return {
      costs: { [name.toLowerCase()]: round(amount) },
      ...(same < 0.8 * paid.length && { unknownCosts: true }),
    }
  }
  return listed.length ? { unknownCosts: true } : {}
}
/** Whether an Agent mostly uses this Chain Attack without switching in */
function isInPlace(casts) {
  const known = casts.filter((c) => c.switchedIn !== undefined)
  const alone = known.filter((c) => !c.switchedIn).length
  return (
    casts[0].action.startsWith('ChainAttack') &&
    alone >= 5 &&
    alone >= known.length / 5
  )
}

/**
 * Actions that members mostly perform without the player, such as attacks that
 * answer those of a teammate
 */
function automatic(casts) {
  const known = casts.filter((c) => c.byPlayer !== undefined)
  return (
    known.length >= 3 &&
    known.filter((c) => c.byPlayer).length < known.length / 2
  )
}

/** How much values differ, relative to their average */
function spread(values) {
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length
  const squares = values.reduce((sum, v) => sum + (v - mean) ** 2, 0)
  return Math.sqrt(squares / values.length) / mean
}

/**
 * Actions that only place or move a unit that attacks all the time, such as the
 * turrets of Norma. What they deal follows the time, however often they are used.
 */
function placesUnit(name, fights) {
  const used = fights.flatMap((f) => {
    const casts = f.casts.filter((c) => c.action === name)
    const rows = new Set(casts.flatMap((c) => c.hits.map((h) => h.row)))
    const dealt = [...f.others, ...f.casts.flatMap((c) => c.hits)]
    return rows.size
      ? [
          {
            uses: casts.length,
            power: total(dealt.filter((h) => rows.has(h.row))),
            seconds: f.seconds,
          },
        ]
      : []
  })
  return (
    // Fewer uses can look like this by chance.
    used.length >= 8 &&
    used.every((f) => f.uses >= 10) &&
    spread(used.map((f) => f.power / f.seconds)) <
      spread(used.map((f) => f.power / f.uses)) / 2
  )
}

function learnAction(all) {
  const [{ key, name }] = all
  const list = all.filter((c) => c.lasts !== undefined)
  if (!list.length) return undefined
  const durationMs = timing(list.map((c) => c.lasts))
  const groups = [
    ...groupBy(
      list.flatMap((c) => c.hits),
      (h) => h.id
    ).values(),
  ].map((found) => {
    const atMs = timing(found.map((h) => h.at))
    const reached = (c) => ms(c.lasts) + SLACK >= mid(atMs)
    const long = list.filter(reached)
    const short = list.filter((c) => !reached(c))
    const casts = new Set(
      list.filter((c) => c.hits.some((h) => found.includes(h)))
    )
    const part = (casts_) =>
      casts_.length && casts_.filter((c) => casts.has(c)).length / casts_.length
    // Projectiles and creations hit even if the action ends before. So does
    // everything in an action that no recording cuts short.
    const free =
      short.length === 0 ||
      part(short) >= part(long) / 2 ||
      mid(durationMs) <= mid(atMs)
    return { found, atMs, free, part: part(free || !long.length ? list : long) }
  })
  /** Hits that most uses have. With `average`, all of them by how often */
  const hitsOf = (average) =>
    groups
      .filter(({ part }) => part >= (average ? 0.1 : 0.5))
      .map(({ found, atMs, free, part }) => {
        const weight = average ? part : 1
        return {
          atMs,
          formula: found[0].row,
          share: round(median(found.map((h) => h.share)) * weight),
          ...(mostlyHeavy(found) && { heavy: true }),
          ...gains(key, {
            ...found[0],
            split: median(found.map((h) => h.split)) * weight,
            sharpness: median(found.map((h) => h.sharpness)) * weight,
          }),
          ...(!free && { whileActing: true }),
        }
      })
      // One recorded hit can stand for more than the whole row.
      .flatMap((hit) => {
        const parts = Math.ceil(hit.share)
        return Array.from({ length: parts }, () => ({
          ...hit,
          ...Object.fromEntries(
            ['share', 'energy', 'decibels', 'adrenaline', 'sharpness'].flatMap(
              (k) => (hit[k] ? [[k, round(hit[k] / parts)]] : [])
            )
          ),
        }))
      })
      .sort((a, b) => mid(a.atMs) - mid(b.atMs))
  const steadyWith = (hits) =>
    list.filter((c) => {
      const power = powerOf(key, { hits }, c)
      return Math.abs(total(c.hits) - power) <= 0.05 * power
    }).length / list.length
  const usual = hitsOf(false)
  const steady = round(steadyWith(usual))
  const swaps = list.flatMap((c) =>
    c.swap === undefined || c.swap - c.at >= c.lasts ? [] : [c.swap - c.at]
  )
  return {
    name,
    durationMs,
    ...(swaps.length > 1 && { swapMs: timing(swaps) }),
    ...costsOf(key, all),
    ...(isInPlace(all) && { inPlace: true }),
    hits: steady < 0.8 ? hitsOf(true) : usual,
    casts: list.length,
    steady,
    runs: [...new Set(list.map((c) => c.run))],
  }
}

/** The part of ATK, HP or DEF that a whole row deals at Lv. 12 */
const rowPower = (key, name) => {
  const { terms } = Object.values(skillRows(key))
    .flat()
    .find((r) => r.name === name)
  return terms.reduce((sum, t) => sum + t.factor * mult(t, 12), 0)
}

/** What an action deals if it lasts as long as a recorded one */
const powerOf = (key, { hits }, cast) =>
  hits
    .filter((h) => !h.whileActing || mid(h.atMs) <= ms(cast.lasts) + SLACK)
    .reduce((sum, h) => sum + h.share * rowPower(key, h.formula), 0)

const stunnedSeconds = ({ stuns }) =>
  stuns.reduce((sum, { from, to }) => sum + to - from, 0)

/**
 * Hits that no button press explains, for example those of a turret. They become
 * a steady stream with the average rate of the fights, with and without a Stun.
 */
function learnBackground(key, fights, auto) {
  const rows = new Map()
  for (const fight of fights) {
    const hits = [
      ...fight.others,
      ...fight.casts.filter((c) => auto.has(c.action)).flatMap((c) => c.hits),
    ]
    for (const [id, found] of groupBy(hits, (h) => `${h.row} ${h.stunned}`)) {
      const row = rows.get(id) ?? { hits: [], byFight: new Map() }
      row.hits.push(...found)
      row.byFight.set(
        fight,
        found.reduce((sum, h) => sum + h.share, 0)
      )
      rows.set(id, row)
    }
  }
  const all = fights.reduce(
    (sum, f) =>
      sum + total(f.others) + f.casts.reduce((s, c) => s + total(c.hits), 0),
    0
  )
  return [...rows.values()].flatMap(({ hits, byFight }) => {
    // Too rare to matter
    if (total(hits) < 0.005 * all) return []
    const [{ row, stunned }] = hits
    const seconds = (f) =>
      stunned ? stunnedSeconds(f) : f.seconds - stunnedSeconds(f)
    const time = fights.reduce((sum, f) => sum + seconds(f), 0)
    const share = hits.reduce((sum, h) => sum + h.share, 0)
    const rates = fights
      .filter((f) => seconds(f) > 5)
      .map((f) => (byFight.get(f) ?? 0) / seconds(f) / (share / time))
      .sort((a, b) => a - b)
    const gained = {}
    for (const hit of hits)
      for (const [name, value] of Object.entries(gains(key, hit)))
        gained[name] = (gained[name] ?? 0) + value
    return [
      {
        formula: row,
        stunned,
        everyMs: ms(time / hits.length),
        share: round(share / hits.length),
        ...(mostlyHeavy(hits) && { heavy: true }),
        ...Object.fromEntries(
          Object.entries(gained).map(([name, value]) => [
            name,
            round(value / hits.length),
          ])
        ),
        // How far the fights are from the average rate
        ...(rates.length > 1 && {
          fights: { min: round(rates[0]), max: round(rates.at(-1)) },
        }),
      },
    ]
  })
}

/** Most visits to keep per Agent */
const MOST_VISITS = 40

/**
 * What the player did from switching to an Agent until switching away. The same
 * sequence of actions counts as one visit, with its median times.
 */
function learnVisits(fights, actions) {
  const known = (c) => Object.hasOwn(actions, c.action)
  const all = fights.flatMap(({ visits }) =>
    visits.flatMap((casts) => {
      // Leave out what comes after an action without a definition.
      const end = casts.findIndex((c) => !known(c))
      const part = end < 0 ? casts : casts.slice(0, end)
      return part.length ? [part] : []
    })
  )
  const lengthOf = (casts) => {
    const last = casts.at(-1)
    return last.at - casts[0].at + (last.lasts ?? 0)
  }
  const rate = (casts) =>
    total(casts.flatMap((c) => c.hits)) / Math.max(1, lengthOf(casts))
  const visits = [
    ...groupBy(all, (casts) => casts.map((c) => c.action).join()).values(),
  ]
    .map((same) => ({
      same,
      uses: same.length,
      rate: median(same.map(rate)),
      actions: same[0].map((c) => c.action),
    }))
    .sort((a, b) => b.uses - a.uses || b.rate - a.rate)
  // Usual visits first, but keep one for every action.
  const kept = visits.slice(0, MOST_VISITS)
  const covered = new Set(kept.flatMap((v) => v.actions))
  for (const visit of visits.slice(MOST_VISITS))
    if (visit.actions.some((a) => !covered.has(a))) {
      kept.push(visit)
      for (const action of visit.actions) covered.add(action)
    }
  return kept.map(({ same, uses, actions }) => ({
    actions,
    // From the start of each action to the next one
    ...(actions.length > 1 && {
      afterMs: actions
        .slice(1)
        .map((_, i) => ms(median(same.map((c) => c[i + 1].at - c[i].at)))),
    }),
    uses,
  }))
}

/** The most uses of an action in any minute of a fight */
function mostPerMinute(fights, name) {
  return Math.max(
    ...fights.map(({ casts }) => {
      const at = casts.filter((c) => c.action === name).map((c) => c.at)
      return Math.max(
        0,
        ...at.map((from) => at.filter((t) => t >= from && t < from + 60).length)
      )
    })
  )
}

/** One definition per action, and the hits that need no action */
function learn(key, fights) {
  const auto = new Set()
  const actions = {}
  for (const [name, casts] of groupBy(
    fights.flatMap((f) => f.casts),
    (c) => c.action
  )) {
    if (automatic(casts)) {
      auto.add(name)
      continue
    }
    const action = learnAction(casts)
    if (!action) continue
    if (action.steady < 0.5 && placesUnit(name, fights)) {
      auto.add(name)
      // Using it still starts buffs and takes time.
      actions[name] = { ...action, hits: [], steady: 1 }
      if (process.env.DEBUG) console.log('places a unit:', key, name)
    } else actions[name] = action
  }
  for (const [name, action] of Object.entries(actions))
    action.perMinute = mostPerMinute(fights, name)
  return {
    actions,
    background: learnBackground(key, fights, auto),
    visits: learnVisits(fights, actions),
  }
}

/** Play the actions of a fight with definitions that were learned elsewhere */
function test(key, { actions, background }, fight) {
  const recorded =
    total(fight.others) + fight.casts.reduce((sum, c) => sum + total(c.hits), 0)
  let predicted = 0
  const offsets = []
  for (const cast of fight.casts) {
    const action = actions[cast.action]
    if (!action) continue
    predicted += powerOf(
      key,
      action,
      cast.lasts === undefined
        ? { ...cast, lasts: mid(action.durationMs) / 1000 }
        : cast
    )
    for (const hit of action.hits) {
      const near = cast.hits.filter((h) => h.row === hit.formula)
      if (near.length)
        offsets.push(
          Math.min(...near.map((h) => Math.abs(ms(h.at) - mid(hit.atMs))))
        )
    }
  }
  const stunned = stunnedSeconds(fight)
  for (const b of background)
    predicted +=
      ((b.stunned ? stunned : fight.seconds - stunned) *
        1000 *
        b.share *
        rowPower(key, b.formula)) /
      b.everyMs
  return { recorded, predicted, offsets }
}

/** Seconds. Without a switch, an Agent's next action follows sooner. */
const AWAY = 0.4

/**
 * The actions of the player, split where they change the Agent. Some logs don't
 * list switches, so a pause has to stand for one there.
 */
function visitsOf(casts) {
  const visits = []
  const listed = casts.some((c) => c.byPlayer !== undefined)
  const inOrder = [...casts].sort((a, b) => a.at - b.at)
  for (const cast of listed ? inOrder.filter((c) => c.byPlayer) : inOrder) {
    const last = listed
      ? visits.at(-1)
      : visits.findLast(([first]) => first.key === cast.key)
    const previous = last?.at(-1)
    if (
      previous?.key === cast.key &&
      (listed || cast.at - previous.at - (previous.lasts ?? 0) <= AWAY)
    )
      last.push(cast)
    else visits.push([cast])
  }
  return visits
}

const fightsOf = {}
for (const f of readdirSync(logs).sort()) {
  if (!f.endsWith('.json') || f === `${without}.json`) continue
  const { casts, others, stuns, seconds } = readCasts(join(logs, f))
  const visits = groupBy(visitsOf(casts), ([first]) => first.key)
  for (const [key, own] of groupBy(casts, (c) => c.key)) {
    if (!total(own.flatMap((c) => c.hits))) continue
    ;(fightsOf[key] ??= []).push({
      run: own[0].run,
      casts: own,
      others: others[key],
      visits: visits.get(key) ?? [],
      stuns,
      seconds,
    })
  }
}

const pct = (x) => (Number.isFinite(x) ? `${(100 * x).toFixed(1)}%` : '')
const report = {}
const errors = []
const allOffsets = []
if (out) mkdirSync(out, { recursive: true })
for (const key of Object.keys(fightsOf).sort()) {
  const fights = fightsOf[key]
  const tests =
    fights.length < 2 || without
      ? []
      : fights.map((fight) =>
          test(
            key,
            learn(
              key,
              fights.filter((f) => f !== fight)
            ),
            fight
          )
        )
  const offsets = tests.flatMap((t) => t.offsets)
  const off = tests.map((t) => t.predicted / t.recorded - 1)
  errors.push(...off)
  allOffsets.push(...offsets)
  const { actions, background, visits } = learn(key, fights)
  const list = Object.values(actions)
  report[key] = {
    fights: fights.length,
    actions: list.length,
    steady: list.filter((a) => a.steady >= 0.8).length,
    'varying cost': list.filter((a) => a.unknownCosts).length,
    background: background.length,
    visits: visits.length,
    'median error': off.length ? pct(median(off.map(Math.abs))) : '',
    lowest: off.length ? pct(Math.min(...off)) : '',
    highest: off.length ? pct(Math.max(...off)) : '',
    '2 frames': pct(offsets.filter((o) => o <= SLACK).length / offsets.length),
  }
  if (!out) continue
  // Name each fight once.
  const runs = fights.map((f) => f.run)
  for (const action of list)
    action.runs = action.runs.map((run) => runs.indexOf(run))
  writeFileSync(
    join(out, `${key}_gen.json`),
    `${JSON.stringify({ runs: runs.map((run) => `${site}${run}`), actions, background, visits })}\n`
  )
}
if (out)
  writeFileSync(
    join(out, 'recordedAgents_gen.json'),
    `${JSON.stringify(Object.keys(report))}\n`
  )
if (without) process.exit()
console.table(report)
const within = (list, limit) =>
  pct(list.filter((x) => Math.abs(x) <= limit).length / list.length)
console.log({
  agents: Object.keys(report).length,
  tests: errors.length,
  medianError: pct(median(errors.map(Math.abs))),
  within10: within(errors, 0.1),
  within20: within(errors, 0.2),
  within2Frames: within(allOffsets, SLACK),
  within100ms: within(allOffsets, 100),
})
