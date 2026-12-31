// Turn recorded fights into definitions of what each action does. Shared by the
// scripts that write them and test them. See docs/agent-actions.md.
import { basename } from 'node:path'
import {
  distinctShares,
  groupBy,
  logFiles,
  median,
  ms,
  mult,
  placesOf,
  quantile,
  readCasts,
  readHabits,
  skillRows,
} from './combat-log.mjs'
import { readSetup } from './recorded-setup.mjs'
import { atMindscape } from './src/combat/agentActions'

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

/** The part of its row that a hit deals, by `average` of the recorded ones */
function sharesOf(hits, average) {
  const of = (name) => round(average(hits.map((h) => h[name] ?? 0)))
  const share = of('share')
  return {
    share,
    ...distinctShares(share, {
      dazeShare: of('dazeShare'),
      buildupShare: of('buildupShare'),
    }),
  }
}

const mostlyHeavy = (hits) =>
  hits.filter((h) => h.heavy).length > hits.length / 2

export const total = (hits) => hits.reduce((sum, h) => sum + h.power, 0)
const mid = (time) => time.ms ?? time
/** Two frames */
export const SLACK = 34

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
 * Skills that the game starts by itself, as their texts say. Logs still name some
 * presses after them, because they often hit first.
 */
const startedByGame =
  /^(BasicAttackSugarburstSparkles|ChainAttackSuppressingTigerCauldron)/

/**
 * Actions that members mostly perform without the player, such as attacks that
 * answer those of a teammate
 */
function automatic(casts) {
  if (startedByGame.test(casts[0].action)) return true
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
    // Fewer uses can look like this by chance.
    return rows.size && casts.length >= 10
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
    used.length >= 8 &&
    spread(used.map((f) => f.power / f.seconds)) <
      spread(used.map((f) => f.power / f.uses)) / 2
  )
}

const parts = [
  'share',
  'dazeShare',
  'buildupShare',
  'energy',
  'decibels',
  'adrenaline',
  'sharpness',
]
const scale = (hit, by) => ({
  ...hit,
  ...Object.fromEntries(
    parts.flatMap((k) => (hit[k] ? [[k, round(hit[k] * by)]] : []))
  ),
})

/** The hits of an action that lasts as long as a recorded one */
const within = (hits, cast) =>
  hits.flatMap(({ chance = 1, ...h }) =>
    !h.whileActing || mid(h.atMs) <= ms(cast.lasts) + SLACK
      ? [{ ...h, chance: Array.isArray(chance) ? chance[cast.place] : chance }]
      : []
  )

/**
 * Hits by how often they happen leave out rare ones and those of long uses. Let
 * every row deal as much as it did on average.
 */
function keepAverage(hits, casts) {
  const sum = (list, row) =>
    list.reduce(
      (all, h) =>
        all + ((h.formula ?? h.row) === row && h.share * (h.chance ?? 1)),
      0
    )
  const by = Object.fromEntries(
    [...new Set(hits.map((h) => h.formula))].map((row) => [
      row,
      casts.reduce((all, c) => all + sum(c.hits, row), 0) /
        casts.reduce((all, c) => all + sum(within(hits, c), row), 0),
    ])
  )
  return hits.map((h) => (by[h.formula] ? scale(h, by[h.formula]) : h))
}

/** Fewer uses don't tell how often a hit happens */
const LEAST_USES = 5
/** Milliseconds. Shorter leads are how long a switch takes */
const LEAST_LEAD = 250

/**
 * What an action needs before it when nothing comes first, for example to charge
 * it. Most start at once, and some players hesitate, so it takes a quick one.
 */
function leadOf(casts) {
  const leads = casts.flatMap((c) => c.lead ?? []).sort((a, b) => a - b)
  const usual = leads.length >= LEAST_USES ? ms(quantile(leads, 0.25)) : 0
  return usual >= LEAST_LEAD ? { leadMs: usual } : {}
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
    // everything in an action that no recording cuts short, and what comes after
    // the usual end, unless only the long uses have it.
    const free =
      short.length === 0 ||
      part(short) >= part(long) / 2 ||
      (mid(durationMs) <= mid(atMs) &&
        !(long.length >= LEAST_USES && part(short) < 0.1 && part(long) > 0.5))
    const able = free || !long.length ? list : long
    const inPlace = [0, 1, 2, 3].map((place) => {
      const uses = able.filter((c) => c.place === place)
      return uses.length >= LEAST_USES ? part(uses) : part(able)
    })
    // Some attacks go on, even after a switch, until the Agent's next one.
    const after = groupBy(
      list.filter((c) => c.next !== undefined),
      (c) => ms(c.next) + SLACK >= mid(atMs)
    )
    const [on, over] = [true, false].map((x) => after.get(x) ?? [])
    const untilNext =
      over.length >= LEAST_USES &&
      on.length >= LEAST_USES &&
      part(over) < 0.1 &&
      part(on) > 0.8
    return { found, atMs, free, part: part(able), inPlace, untilNext }
  })
  /**
   * Hits that most uses have. With `average`, all of them with their chance, or
   * with one for every place in a row.
   */
  const hitsOf = (average, places) => {
    const chanceOf = ({ part, inPlace }) => {
      if (!places) return round(part)
      const parts = inPlace.map((p) => (p > 0.9 ? 1 : p < 0.1 ? 0 : round(p)))
      return parts.every((p) => p === parts[0]) ? parts[0] : parts
    }
    const hits = groups
      .filter(({ part, inPlace }) =>
        places ? Math.max(...inPlace) >= 0.1 : part >= (average ? 0.1 : 0.5)
      )
      .map(({ found, atMs, free, untilNext, ...parts }) => {
        const chance = chanceOf(parts)
        return {
          atMs,
          ...(average && chance !== 1 && { chance }),
          formula: found[0].row,
          ...sharesOf(found, median),
          ...(mostlyHeavy(found) && { heavy: true }),
          ...gains(key, {
            ...found[0],
            split: median(found.map((h) => h.split)),
            sharpness: median(found.map((h) => h.sharpness)),
          }),
          ...(!free && { whileActing: true }),
          ...(chance !== 1 && untilNext && { untilNext }),
        }
      })
    return (
      (average ? keepAverage(hits, list) : hits)
        // One hit can stand for more than the whole row.
        .flatMap((hit) => {
          const times = Math.ceil(hit.share)
          return Array.from({ length: times }, () => scale(hit, 1 / times))
        })
        .sort((a, b) => mid(a.atMs) - mid(b.atMs))
    )
  }
  const steadyWith = (hits) =>
    list.filter((c) => {
      const power = powerOf(key, { hits }, c)
      return Math.abs(total(c.hits) - power) <= 0.05 * power
    }).length / list.length
  let hits = hitsOf(false)
  let steady = round(steadyWith(hits))
  if (steady < 0.8) {
    hits = hitsOf(true)
    const inPlaces = hitsOf(true, true)
    const better = round(steadyWith(inPlaces))
    if (better > Math.max(steady, steadyWith(hits)) + 0.1) {
      hits = inPlaces
      steady = better
    }
  }
  const swaps = list.flatMap((c) =>
    c.swap === undefined || c.swap - c.at >= c.lasts ? [] : [c.swap - c.at]
  )
  return {
    name,
    durationMs,
    ...(swaps.length > 1 && { swapMs: timing(swaps) }),
    ...costsOf(key, all),
    ...(isInPlace(all) && { inPlace: true }),
    ...leadOf(all),
    hits,
    casts: list.length,
    steady,
    runs: [...new Set(list.map((c) => c.run))],
  }
}

/** The part of ATK, HP or DEF that a whole row deals at Lv. 12 */
export const rowPower = (key, name) => {
  const { terms } = Object.values(skillRows(key))
    .flat()
    .find((r) => r.name === name)
  return terms.reduce((sum, t) => sum + t.factor * mult(t, 12), 0)
}

/** What an action deals if it lasts as long as a recorded one */
const powerOf = (key, { hits }, cast) =>
  within(hits, cast).reduce(
    (sum, h) => sum + h.share * (h.chance ?? 1) * rowPower(key, h.formula),
    0
  )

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
    // Heavy hits set off Anomalies and more, so they need their own stream.
    for (const [id, found] of groupBy(
      hits,
      (h) => `${h.row} ${h.stunned} ${!!h.heavy}`
    )) {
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
    if (total(hits) < 0.001 * all) return []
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
        ...sharesOf(
          hits,
          (values) => values.reduce((sum, v) => sum + v, 0) / values.length
        ),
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

/**
 * Mindscapes that change the hits of an action. The skill text has to say so and
 * the recordings have to show it: players with a high Mindscape also differ in
 * other ways, such as their squads. Leave out what `kitFollowUps` adds, such as
 * the Azure Flashes of Soldier 0 - Anby.
 * https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1201.json
 * https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1621.json
 */
const mindscapeChanges = {
  // Two Ha-Oto no Ya for each Electro Quiver
  Harumasa: { mindscape: 1, actions: ['BasicAttackHaOtoNoYa'] },
  // Two more Giant Windstorms, 3s and 6s later. Many belong to no action then.
  Roxy: {
    mindscape: 6,
    actions: [
      'SpecialAttackForgiveMeForNotSeeingYouOff',
      'EyeOfTheStormGiantWindstormPerSecond',
    ],
    background: true,
  },
}

/**
 * Learn what a Mindscape changes from the fights before and after it
 * @param casts The uses of each action
 * @returns nothing if either side has too few uses
 */
function learnChange(key, fights, casts, auto) {
  const change = mindscapeChanges[key]
  if (!change) return undefined
  const [before, after] = [false, true].map((isAfter) => {
    const belongs = (x) => x.mindscape >= change.mindscape === isAfter
    const actions = change.actions.map((name) => [
      name,
      learnAction((casts.get(name) ?? []).filter(belongs)),
    ])
    return actions.every(([, action]) => action?.casts >= LEAST_USES)
      ? {
          actions: Object.fromEntries(actions),
          ...(change.background && {
            background: learnBackground(key, fights.filter(belongs), auto),
          }),
        }
      : undefined
  })
  return before && after && { before, after, mindscape: change.mindscape }
}

/** One definition per action, and the hits that need no action */
export function learn(key, fights) {
  const auto = new Set()
  const actions = {}
  const placed = fights.flatMap((f) => {
    const places = placesOf(f.casts)
    return f.casts.map((c) => ({
      ...c,
      place: places.get(c),
      mindscape: f.mindscape,
    }))
  })
  const byName = groupBy(placed, (c) => c.action)
  for (const [name, casts] of byName) {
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
  const change = learnChange(key, fights, byName, auto)
  Object.assign(actions, change?.before.actions)
  const runs = fights.map((f) => f.run)
  for (const [name, action] of [
    ...Object.entries(actions),
    ...Object.entries(change?.after.actions ?? {}),
  ]) {
    action.perMinute = mostPerMinute(fights, name)
    // Name each fight once.
    action.runs = action.runs.map((run) => runs.indexOf(run))
  }
  return {
    runs,
    actions,
    background: change?.before.background ?? learnBackground(key, fights, auto),
    visits: learnVisits(fights, actions),
    ...(change && {
      upgraded: { mindscape: change.mindscape, ...change.after },
    }),
  }
}

/** Play the actions of a fight with definitions that were learned elsewhere */
export function testActions(key, learned, fight) {
  const { actions, background } = atMindscape(learned, fight.mindscape)
  const recorded =
    total(fight.others) + fight.casts.reduce((sum, c) => sum + total(c.hits), 0)
  let predicted = 0
  const offsets = []
  const places = placesOf(fight.casts)
  for (const cast of fight.casts.map((c) => ({ ...c, place: places.get(c) }))) {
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

/**
 * What every Agent did in the logs of a directory, by Agent and fight
 * @param habits What the fights tell about each Agent, from `readHabits`
 */
export const readFights = (logs, without, habits = readHabits(logs)) =>
  fightsByAgent(
    logFiles(logs)
      .filter((file) => basename(file) !== `${without}.json`)
      .map((file) => readFight(file, habits))
  )

/** What `readCasts` tells about a fight, and the Mindscape of each Agent */
export const readFight = (file, habits) => ({
  ...readCasts(file, habits),
  mindscapes: Object.fromEntries(
    readSetup(file).squad.members.map((m) => [m.key, m.mindscape])
  ),
})

/** @param fights From `readFight` */
export function fightsByAgent(fights) {
  const fightsOf = {}
  for (const { casts, others, stuns, seconds, mindscapes } of fights) {
    const visits = groupBy(visitsOf(casts), ([first]) => first.key)
    for (const [key, own] of groupBy(casts, (c) => c.key)) {
      if (!total(own.flatMap((c) => c.hits))) continue
      ;(fightsOf[key] ??= []).push({
        run: own[0].run,
        mindscape: mindscapes[key],
        casts: own,
        others: others[key],
        visits: visits.get(key) ?? [],
        stuns,
        seconds,
      })
    }
  }
  return fightsOf
}
