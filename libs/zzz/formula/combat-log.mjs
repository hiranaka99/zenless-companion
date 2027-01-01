// Shared by the scripts that read recorded fights. See docs/rotations.md.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { nameToKey } from '@zenless-companion/common/util'
import { getHitRows } from '@zenless-companion/zzz/dm'
import remielle from '@zenless-companion/zzz/stats/char/Remielle'
import { kitFollowUps } from './src/combat/kitRules'
import { goesOnWith, placeInRow, rowGapMs } from './src/combat/rotation'
import { formulaCatalog } from './src/meta/formulaCatalog'

const source = 'libs/zzz/dm/HakushinData/character'
const characterIdMap = JSON.parse(
  readFileSync('libs/zzz/dm/src/dm/character/characterIdMap.json', 'utf8')
)
export const skillKeys = {
  Basic: 'basic',
  Dodge: 'dodge',
  Special: 'special',
  Chain: 'chain',
  Assist: 'assist',
}

/**
 * Versions of a skill that the game data doesn't list on their own. Each deals
 * exactly what the listed one does at the same skill level.
 */
const sameSkill = {
  1031203: 1031202, // Nicole's enhanced Dash Attack
  1081005: 1081004, // Billy's Crouching Fire
  1181016: 1181005, // Grace's Special Attack with Zap
  1181017: 1181006, // Grace's EX Special Attack with Zap
  1361021: 1361008, // Trigger's Harmonizing Shot after a Chain Attack
  1181013: 1181005, // Grace's Special Attack from Mindscape 6
  1181014: 1181006, // Grace's EX Special Attack from Mindscape 6
  1321022: 1321003, // Evelyn's third Razor Wire instead of an explosion
}
/**
 * Grace's Mindscape 6 throws one grenade more, each with twice the DMG. The
 * sheet multiplies the row by both, so a grenade is a smaller part of it.
 */
const strongerSkill = {
  1181013: { power: 2, part: 1 / 2 },
  1181014: { power: 2, part: 2 / 3 },
}

/**
 * Skills that the sheets add on their own, because the skill text doesn't list
 * them. `FeverRecovery` is in the same rows of the game table as their hits.
 */
const addedRows = {
  Remielle: remielle.phaseFlow.map((hit, i) => ({
    skillId: `${1581022 + i}`,
    name: `phaseFlow${i + 1}`,
    skill: 'special',
    hit,
    FeverRecovery: 687500,
  })),
}

export const ms = (seconds) => Math.round(seconds * 1000)

/** The logs in a directory */
export const logFiles = (logs) =>
  readdirSync(logs)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => join(logs, f))

export function readLog(file) {
  const log = JSON.parse(readFileSync(file, 'utf8'))
  assert.equal(log.format, 'combat-log/2')
  /**
   * The rows of a column table as objects, with their indexed values resolved.
   * Hits have 132 columns, so theirs are getters. Spreading one copies nothing.
   */
  function table(name) {
    // An empty table can be a plain list.
    const { columns = [], values = {}, rows = [] } = log[name] ?? {}
    const rawOf = {}
    const readers = columns.map((column, i) => {
      const list = Array.isArray(values[column]) ? values[column] : undefined
      const read = (row) => (list && row[i] !== null ? list[row[i]] : row[i])
      rawOf[column] = read
      return [
        column,
        column === 'skill_id'
          ? (row) => sameSkill[read(row)] ?? read(row)
          : read,
      ]
    })
    if (name !== 'hits')
      return rows.map((row) =>
        Object.fromEntries(readers.map(([column, read]) => [column, read(row)]))
      )
    const skillId = rawOf.skill_id
    /** Some logs only have the raw name of skills that were new. */
    const abilityOf = (row) => {
      const ability = rawOf.ability?.(row)
      const id = skillId?.(row)
      return ability && ability === rawOf.client_name?.(row) && skillOwner(id)
        ? (skillRows(skillOwner(id))[id]?.[0].ability?.Name ?? ability)
        : ability
    }
    class Hit {
      #row
      constructor(row) {
        this.#row = row
      }
      static {
        for (const [column, read] of [...readers, ['ability', abilityOf]])
          Object.defineProperty(Hit.prototype, column, {
            configurable: true,
            get() {
              return read(this.#row)
            },
          })
      }
      /** How it differs from the skill whose ID it gets, if it does */
      get stronger() {
        return strongerSkill[skillId?.(this.#row)]
      }
    }
    return rows.map((row) => new Hit(row))
  }
  return { log, table }
}

/** The Agent that a numeric skill ID belongs to, if Companion has them */
export const skillOwner = (skillId) =>
  Number.isInteger(skillId)
    ? characterIdMap[Math.floor(skillId / 1000)]
    : undefined

/** The formula rows that contain each skill of an Agent, by skill ID */
const rowsByAgent = {}
export const skillRows = (key) => (rowsByAgent[key] ??= readRows(key))

function readRows(key) {
  const id = Object.keys(characterIdMap).find((i) => characterIdMap[i] === key)
  const raw = JSON.parse(readFileSync(`${source}/${id}.json`, 'utf8'))
  const rowsOf = {}
  for (const [section, skill] of Object.entries(skillKeys))
    for (const ability of raw.Skill[section].Description) {
      if (!nameToKey(ability.Name)) continue
      getHitRows(key, ability).forEach(({ terms }, i) => {
        const name = `${nameToKey(ability.Name)}_${i}`
        if (!formulaCatalog[key][name]) return
        for (const { skillId } of terms) {
          rowsOf[skillId] ??= []
          if (!rowsOf[skillId].some((r) => r.name === name))
            rowsOf[skillId].push({ key, name, skill, terms, ability })
        }
      })
    }
  for (const { skillId, name, skill, hit, ...gains } of addedRows[key] ?? []) {
    // The raw values are ten thousandths.
    const data = Object.fromEntries(
      Object.entries(hit).map(([field, value]) => [field, value * 10000])
    )
    const terms = [{ skillId, factor: 1, data: { ...data, ...gains } }]
    rowsOf[skillId] = [{ key, name, skill, terms }]
  }
  return rowsOf
}

/** The DMG Multiplier of one term of a row */
export const mult = ({ data }, level) =>
  (data.DamagePercentage + data.DamagePercentageGrowth * (level - 1)) / 10000

const dazeMult = ({ data }, level) =>
  (data.StunRatio + data.StunRatioGrowth * (level - 1)) / 10000

/**
 * The part of a row's DMG Multiplier that one recorded hit deals. Parries only
 * have a Daze Multiplier.
 */
export function hitShare({ terms }, skillId, split, level) {
  const term = terms.find((t) => t.skillId === String(skillId))
  const by = terms.some((t) => mult(t, level)) ? mult : dazeMult
  const total = terms.reduce((sum, t) => sum + t.factor * by(t, level), 0)
  return (split * by(term, level)) / total
}

const buildupMult = ({ data }) => data.AttributeInfliction ?? 0

/**
 * The parts of a row's Daze and Anomaly Buildup that one recorded hit deals. In
 * a row that adds skills up, they aren't the same as its part of the damage.
 */
export function otherShares({ terms }, skillId, split, level) {
  const term = terms.find((t) => t.skillId === String(skillId))
  const part = (by) => {
    const total = terms.reduce((sum, t) => sum + t.factor * by(t, level), 0)
    return total ? (split * by(term, level)) / total : undefined
  }
  return { dazeShare: part(dazeMult), buildupShare: part(buildupMult) }
}

/** Without the shares that match the part of the damage */
export const distinctShares = (share, others) =>
  Object.fromEntries(
    Object.entries(others).filter(
      ([, other]) =>
        other !== undefined && Math.abs(other - share) > 0.02 * share
    )
  )

/** Seconds. Hits can follow their action this late, such as a bouncing shot */
const REACH = 6
const FRAME = 1 / 60
export const quantile = (sorted, q) => {
  const at = (sorted.length - 1) * q
  const low = sorted[Math.floor(at)]
  return low + (sorted[Math.ceil(at)] - low) * (at % 1)
}
export const median = (values) =>
  quantile(
    [...values].sort((a, b) => a - b),
    0.5
  )
export function groupBy(items, key) {
  const groups = new Map()
  for (const item of items) {
    const k = key(item)
    const group = groups.get(k)
    if (group) group.push(item)
    else groups.set(k, [item])
  }
  return groups
}

/**
 * When the player took over another member. The other rows belong to members who
 * join in by themselves, such as Ju Fufu.
 */
export const readSwitches = (table) =>
  table('switchIns').filter((s) => !/^type \d|stays off field/.test(s.label))

function hitOf(rows, h, at) {
  const [row] = rows[h.skill_id]
  const term = row.terms.find((t) => t.skillId === String(h.skill_id))
  const { part = 1, power = 1 } = h.stronger ?? {}
  return {
    skillId: h.skill_id,
    row: row.name,
    share: part * hitShare(row, h.skill_id, h.hit_split, 12),
    ...otherShares(row, h.skill_id, h.hit_split, 12),
    split: h.hit_split,
    // The part of ATK, HP or DEF that the hit deals at Lv. 12
    power: power * h.hit_split * mult(term, 12),
    sharpness: Number(h.sharpness_gained) || 0,
    stunned:
      h.during_stun === 'Yes' || h.during_stun === 1 || h.during_stun === true,
    heavy: Boolean(h.heavy),
    at,
  }
}

/** A switch and the action that comes with it can be this far apart */
const SAME = 0.08
/** Seconds from a switch to its parry, and on to the next input. Medians */
const PARRY = 0.18
const AFTER_PARRY = 0.64
/** A listed one that takes longer isn't the parry itself. */
const LANDS = 1.5
/**
 * No Ultimate is this short. Where a log only knows one from its cost, it can end
 * it at once, as for most of Lucia's. It lasts until the next input then.
 */
const ENDS_AT_ONCE = 0.1

/**
 * Most logs show a parry only as a switch and a hit without damage. Others list
 * the wait for the attack as well, which can take seconds. Its parry replaces it.
 */
function withParries(casts, hits, switches) {
  const waits = new Set()
  const own = (list, h) =>
    list.filter((x) => x.member === h.attacker && x.time_s <= h.time_s + FRAME)
  const found = hits.flatMap((h) => {
    if (!/^Defensive Assist/.test(h.ability)) return []
    const listed = own(casts, h).at(-1)
    const from = own(switches, h).at(-1)?.time_s
    if (/^Defensive Assist/.test(listed?.ability)) {
      if (h.time_s - listed.time_s < LANDS) return []
      if (!(from > listed.time_s + 0.5)) waits.add(listed)
    }
    // A parry is how the member comes in. So it is before their next press, even
    // if that one is listed right before the parry lands.
    const isNext = listed?.time_s > h.time_s - PARRY - FRAME
    const time_s = Math.max(
      h.time_s - from < 1 ? from : h.time_s - PARRY,
      isNext ? 0 : (listed?.time_s ?? 0)
    )
    const next = casts.find(
      (c) => c.member === h.attacker && c.time_s > h.time_s + FRAME
    )
    return {
      time_s,
      end_s: Math.min(h.time_s + AFTER_PARRY, next?.time_s ?? 1e9),
      member: h.attacker,
      skill_id: h.skill_id,
      ability: h.ability,
      activated_by: 'parry',
    }
  })
  // Logs also list some where nothing was parried, 36 of them for Nangong Yu.
  const lands = (cast) =>
    hits.some(
      (h) =>
        h.attacker === cast.member &&
        /^Defensive Assist/.test(h.ability) &&
        h.time_s >= cast.time_s - FRAME &&
        h.time_s < cast.time_s + LANDS
    )
  return [
    // First, so that sorting by time keeps them before a press of the same time
    ...found,
    ...casts.filter(
      (c) => !waits.has(c) && (!/^Defensive Assist/.test(c.ability) || lands(c))
    ),
  ]
}

/** What these states perform when a log lists them under one of these names */
const misnamed = {
  Vivian_Branch_Air: {
    listed: /Featherbloom|unconfirmed/,
    ability: 'Basic Attack: Fluttering Frock - Suspension',
  },
  Jufufu_AssaultAid: {
    listed: /Suppressing Tiger Cauldron/,
    ability: 'Assist Follow-Up: Feral Blazing Maw',
  },
  Jufufu_ExQTE: {
    listed: /Suppressing Tiger Cauldron/,
    ability: 'Ultimate: Tiger Seven Forms - Raging Tiger Explosion',
  },
  // The last hits of the Ultimate land during the attack after it.
  Jufufu_Rush: {
    listed: /^Ultimate/,
    ability: 'Dash Attack: Tiger Seven Forms - Tiger Charge',
  },
  Rina_ExQTE: {
    listed: /Queen's Attendants \(/,
    ability: "Ultimate: The Queen's Attendants",
  },
}
/** Vivian and Norma's turrets use these by themselves, so they are no presses. */
const neverPressed =
  /^Basic Attack: Featherbloom$|^Special Attack: Target Practice$|^EX Special Attack: Explosive Experiment/

const stateOf = (cast) =>
  /^skill start \((.+)\)$/.exec(cast.activated_by)?.[1] ?? ''

function rename(cast) {
  const found = misnamed[stateOf(cast)]
  return found?.listed.test(cast.ability)
    ? { ...cast, ability: found.ability }
    : cast
}

/** What a state performs, by the end of its name */
const performs = [
  [/_Normal$/, /^Basic Attack/],
  [/_Sp$/, /^Special Attack/],
  [/_ExSp/, /^EX Special Attack/],
  [/_BeHitAid$/, /^Quick Assist/],
  [/_AssaultAid$/, /^Assist Follow-Up/],
  [/_QTE$/, /^Chain Attack/],
  [/_ExQTE$/, /^Ultimate/],
]
/** What a cost pays for, in logs without the states */
const pays = [
  [/^Decibels spend/, /^Ultimate/],
  [/^Energy spend/, /^EX Special Attack/],
]
/** These go on by themselves, so they often hit first after another press. */
const automaticName = new RegExp(
  [
    'unconfirmed',
    'no damage',
    'per second$',
    'Featherbloom$',
    'Suppressing Tiger Cauldron$',
    'Sugarburst Sparkles',
    'Tanuki Helper',
    'Target Practice$',
    'Explosive Experiment',
    'Chord - Tone Cluster$',
  ].join('|'),
  'i'
)

/**
 * Older logs never tell the state. What was paid does, or else the first hit
 * that isn't left over from the press before.
 * @param hits Of what the player presses, before the member's next press
 */
function landedWithoutState(cast, hits, before) {
  const paid = pays.find(([cost]) => cost.test(cast.activated_by))?.[1]
  const own = hits.filter(
    (h) =>
      !isFromKit(
        skillOwner(h.skill_id),
        skillRows(skillOwner(h.skill_id))[h.skill_id]?.[0].name
      )
  )
  // One press can have hits of several parts of its skill.
  if (own.some((h) => cast.ability?.startsWith(h.ability))) return undefined
  const isLeftOver = (h) => h.ability === before?.ability
  // An Ultimate can land later than this looks.
  if (paid?.test('Ultimate')) return own.find((h) => paid.test(h.ability))
  const fits = paid ? own.filter((h) => paid.test(h.ability)) : []
  return (
    fits.find((h) => !isLeftOver(h)) ??
    fits[0] ??
    own.find((h) => !isLeftOver(h))
  )
}

/**
 * Logs name a press after its first hit, which can come from something else that
 * happens at the time. If the press never lands that attack, and it can't be what
 * its state performs, name it after the attack that it does land.
 */
function byOwnHits(casts, hits) {
  const hitsOf = groupBy(hits, (h) => h.attacker)
  const last = new Map()
  const next = new Map()
  for (const cast of casts.toReversed()) {
    next.set(cast, last.get(cast.member)?.time_s ?? Number.POSITIVE_INFINITY)
    last.set(cast.member, cast)
  }
  /** The previous press of each member, with its corrected name */
  const before = new Map()
  const corrected = (cast) => {
    const state = stateOf(cast)
    const isAutomatic = !cast.ability || automaticName.test(cast.ability)
    const all = hitsOf.get(cast.member) ?? []
    const last = before.get(cast.member)
    // Without a payment, it can't be the EX Special Attack that already hits.
    const wasGoingOn =
      !state &&
      last &&
      last.ability !== cast.ability &&
      /^EX Special Attack/.test(cast.ability) &&
      !/ spend/.test(cast.activated_by) &&
      all.some(
        (h) =>
          h.ability === cast.ability &&
          h.time_s >= last.time_s &&
          h.time_s < cast.time_s - FRAME
      )
    if (!state && !isAutomatic && !wasGoingOn) return cast
    const kind = performs.find(([name]) => name.test(state))?.[1]
    if (state && !isAutomatic && (!kind || kind.test(cast.ability))) return cast
    const until = Math.min(cast.time_s + LANDS, next.get(cast))
    const own = all.filter(
      (h) =>
        h.time_s >= cast.time_s &&
        h.time_s < until &&
        skillOwner(h.skill_id) &&
        h.ability
    )
    if (state && !isAutomatic && own.some((h) => h.ability === cast.ability))
      return cast
    const pressed = own.filter(
      (h) =>
        !automaticName.test(h.ability) &&
        !isCyclone(h.ability) &&
        !(wasGoingOn && h.ability === cast.ability)
    )
    const hit = state
      ? pressed.find((h) => kind?.test(h.ability) ?? true)
      : landedWithoutState(cast, pressed, last)
    return hit
      ? { ...cast, ability: hit.ability, skill_id: hit.skill_id }
      : cast
  }
  return casts.map((cast) => {
    const named = corrected(cast)
    before.set(cast.member, named)
    return named
  })
}

/**
 * Kits start these by themselves, so they belong to no action. What only a
 * Mindscape adds can be a usual attack too, such as Soldier 0 - Anby's Azure Flash.
 */
const isFromKit = (key, row) =>
  kitFollowUps[key]?.some(
    (f) =>
      (f.row === row || f.stunRow === row) &&
      !f.on?.every((trigger) => trigger.mindscape)
  ) || isCyclone(row)
const isCyclone = (name) => /^(Sweeping|Condensed) ?Cyclone/.test(name)

/**
 * Mindscape 6 of Roxy adds two Giant Windstorms to each throw of her hammer, and
 * `kitFollowUps` does too. So keep only the first one, which has seven hits.
 */
function withoutExtraStorms(hits) {
  let left = 0
  let last = Number.NEGATIVE_INFINITY
  return hits.filter((h) => {
    if (/: Forgive Me for Not Seeing You Off$/.test(h.ability)) {
      if (h.time_s - last > 1) left = 7
      last = h.time_s
    }
    return !/^Eye of the Storm Giant/.test(h.ability) || left-- > 0
  })
}

/** What the states of Velina's attacks perform */
const velinaStates = {
  Velina_ExSp: /^EX Special Attack/,
  Velina_Sp: /^Special Attack/,
  Velina_Normal: /^Basic Attack/,
}
/**
 * Logs name a press after its first hit. With Velina, that is often one of a
 * cyclone, although nobody can press these. The next hit of an attack tells it.
 */
const withoutCyclones = (casts, hits) =>
  casts.flatMap((cast) => {
    if (!isCyclone(cast.ability)) return [cast]
    const state = stateOf(cast)
    const until = Math.min(
      cast.time_s + LANDS,
      (casts.find(
        (c) => c.member === cast.member && c.time_s > cast.time_s + FRAME
      )?.time_s ?? Number.POSITIVE_INFINITY) + 0.3
    )
    const hit = hits.find(
      (h) =>
        h.attacker === cast.member &&
        h.time_s >= cast.time_s &&
        h.time_s < until &&
        skillOwner(h.skill_id) &&
        !isCyclone(h.ability) &&
        (velinaStates[state]?.test(h.ability) ?? true)
    )
    return hit
      ? [{ ...cast, ability: hit.ability, skill_id: hit.skill_id }]
      : []
  })

/**
 * Remielle's Assist goes over into Fleeting Grace. Then the logs list both as one
 * Fleeting Grace, and the last hits of every Fleeting Grace as another one.
 */
function withRemiellesAssist(casts, hits) {
  const isFleeting = (c) => c?.ability === 'Basic Attack: Fleeting Grace'
  const isAssist = (h) => h.ability === 'Assist: Flower & Feather Dance'
  const found = []
  for (const cast of casts) {
    const last = found.findLast((c) => c.member === cast.member)
    if (!isFleeting(cast)) {
      found.push(cast)
      continue
    }
    if (isFleeting(last) && cast.time_s - last.time_s < REACH) {
      last.end_s = cast.end_s
      continue
    }
    const own = hits.filter(
      (h) =>
        h.attacker === cast.member &&
        h.time_s >= cast.time_s &&
        h.time_s <= (cast.end_s ?? cast.time_s)
    )
    const assist = own.findLast(isAssist)
    if (!assist) {
      found.push({ ...cast })
      continue
    }
    const from = assist.time_s + FRAME
    found.push(
      { ...cast, ability: assist.ability, end_s: from },
      { ...cast, time_s: from }
    )
  }
  return found
}

/**
 * Before 3.4.4, the special EX Special Attack that Sunbringer's Mindscape 6 adds
 * to the Ultimate was listed as a usual one, with some of its hits. The skill text
 * gives it no damage, and later logs don't list it.
 * @returns when they start and end
 */
function specialTorches(casts, name) {
  const own = casts.filter((c) => c.member === name)
  return own.flatMap((c, i) =>
    /Torch of Eternal Day$/.test(c.ability) &&
    /^Ultimate: "By This Wish/.test(own[i - 1]?.ability) &&
    c.time_s - own[i - 1].end_s <= SAME
      ? [{ from: c.time_s, to: c.end_s ?? c.time_s + 1 }]
      : []
  )
}

/**
 * How the listed presses of each action of a member start: the name of the
 * first hit, when it lands, how long the action lasts and how many hits it has
 * @param hits Of the member
 */
function startsOf(casts, hits) {
  const hitsOf = groupBy(hits, (h) => nameToKey(h.ability))
  return Object.fromEntries(
    [...groupBy(casts, (c) => c.action)].map(([action, listed]) => {
      const own = hitsOf.get(action) ?? []
      const lengths = listed.flatMap((c) => c.lasts ?? [])
      const usual = lengths.length ? median(lengths) : undefined
      return [
        action,
        listed.map((c) => {
          const hit = own.find((h) => follows(c, h))
          return {
            hit: hit?.client_name,
            after: hit && hit.time_s - c.at,
            lasts: c.lasts,
            hits: hitsWithin(own, c.at, usual).length,
            name: c.name,
            skillId: c.skillId,
          }
        }),
      ]
    })
  )
}

/** What most presses of an action have in common, if anything */
function usualStart(starts) {
  const [same] = [
    ...groupBy(
      starts.filter((s) => s.hit !== undefined),
      (s) => s.hit
    ).values(),
  ].sort((a, b) => b.length - a.length)
  if (!same || same.length < 2 || same.length < 0.6 * starts.length)
    return undefined
  const after = median(same.map((s) => s.after))
  if (median(same.map((s) => Math.abs(s.after - after))) > 0.1) return undefined
  const lengths = starts.flatMap((s) => s.lasts ?? [])
  return {
    ...same[0],
    after,
    lasts: lengths.length ? median(lengths) : undefined,
    hits: median(starts.map((s) => s.hits)),
  }
}

const follows = (cast, hit) =>
  hit.time_s >= cast.at - FRAME && hit.time_s < cast.at + REACH

const hitsWithin = (hits, at, lasts = 1) =>
  hits.filter((h) => h.time_s >= at - FRAME && h.time_s <= at + lasts + 0.5)

/**
 * Some logs miss presses, mostly right after a switch, and some never list an
 * action. Hits that start like those of the listed ones show them.
 * @param hits Of the member
 * @param starts How the actions start in this fight
 * @param elsewhere How they start in others
 * @param isActive Whether the member is on the field at a time
 * @param isShown Whether the log shows that a skill without a press starts then
 */
function missingCasts(casts, hits, starts, elsewhere, isActive, isShown) {
  const hitsOf = groupBy(hits, (h) => nameToKey(h.ability))
  /** Hits during another attack can be a part of it. */
  const isBusy = (at) =>
    casts.some(
      (c) =>
        !/NoDamage$/.test(c.action) &&
        c.at < at + 0.1 &&
        c.at + (c.lasts ?? 0) > at + 0.6
    )
  /** After a switch, the previous member finishes what the player started. */
  const continues = (at) =>
    casts.some(
      (c) =>
        c.byPlayer &&
        c.lasts !== undefined &&
        Math.abs(at - c.at - c.lasts) <= 0.1
    )
  const { run, version, key } = casts[0]
  return [...hitsOf].flatMap(([action, own]) => {
    const start =
      usualStart(starts[key]?.[action] ?? []) ?? elsewhere[key]?.starts[action]
    // Without hits of its own, it can't be told from anything else.
    if (!(start?.hits >= 1)) return []
    const known = casts.filter((c) => c.action === action)
    const { after, lasts, name, skillId } = start
    for (const h of own) {
      const at = h.time_s - after
      // Some logs list the start with the first hit.
      const shown = isShown(at) || isShown(h.time_s)
      if (
        h.client_name === start.hit &&
        at >= 0 &&
        (isActive(h.time_s) ||
          continues(at) ||
          (shown && isActive(at + 0.1))) &&
        (shown || !isBusy(at)) &&
        !known.some((c) => follows(c, h)) &&
        // Fewer hits can belong to the end of another action.
        hitsWithin(own, at, lasts).length >= 0.9 * start.hits
      )
        known.push({
          run,
          version,
          key,
          action,
          name,
          skillId,
          at,
          lasts,
          byPlayer: true,
          inferred: true,
          hits: [],
        })
    }
    return known.filter((c) => c.inferred)
  })
}

/**
 * What the logs of a directory tell about each Agent, for `readCasts`:
 * - `starts` how actions start, by action
 * - `delays` after how many seconds an action follows another one without the
 *   player, by both actions
 * - `uses` how many hits of each name its usual uses have, by action
 * - `follows` after how many seconds hits that belong to no listed action follow
 *   one, by the name of the hit and the action
 */
export const readHabits = (logs) =>
  habitsOf(logFiles(logs).map((file) => readCasts(file)))

/** @param fights What `readCasts` tells about each */
export function habitsOf(fights) {
  const startsOf = {}
  const delaysOf = {}
  const usesOf = {}
  const followsOf = {}
  for (const { casts, starts, uses, follows } of fights) {
    for (const [key, hits] of Object.entries(follows))
      for (const [hit, actions] of Object.entries(hits))
        for (const [action, list] of Object.entries(actions))
          (((followsOf[key] ??= {})[hit] ??= {})[action] ??= []).push(...list)
    for (const [key, actions] of Object.entries(uses))
      for (const [action, list] of Object.entries(actions))
        ((usesOf[key] ??= {})[action] ??= []).push(...list)
    for (const [key, actions] of Object.entries(starts))
      for (const [action, list] of Object.entries(actions))
        ((startsOf[key] ??= {})[action] ??= []).push(list)
    for (const [key, own] of groupBy(casts, (c) => c.key))
      for (const [i, cast] of own.entries()) {
        const last = own[i - 1]
        if (
          cast.byPlayer === false &&
          last?.byPlayer &&
          last.action !== cast.action
        )
          ((delaysOf[key] ??= {})[followId(last, cast)] ??= []).push(
            cast.at - last.at
          )
      }
  }
  const each = (actions, usual) =>
    Object.fromEntries(
      Object.entries(actions ?? {}).flatMap(([action, list]) => {
        const found = usual(list, action)
        return found === undefined ? [] : [[action, found]]
      })
    )
  return Object.fromEntries(
    Object.keys(startsOf).map((key) => [
      key,
      {
        starts: each(
          startsOf[key],
          (fights) =>
            usualStart(fights.flatMap((list) => usualStart(list) ?? [])) ??
            // Most fights can list a press of a combo once, or never.
            (fights.flat().length >= 5 ? usualStart(fights.flat()) : undefined)
        ),
        delays: each(delaysOf[key], (list) => {
          const usual = median(list)
          const near = list.filter((d) => Math.abs(d - usual) <= 0.1)
          return list.length >= 5 && near.length >= 0.7 * list.length
            ? usual
            : undefined
        }),
        uses: each(usesOf[key], (list) =>
          [...groupBy(list, (use) => JSON.stringify([...use].sort())).values()]
            .filter((same) => same.length >= Math.max(3, 0.1 * list.length))
            .map(([use]) => use)
        ),
        follows: each(followsOf[key], (actions) =>
          each(actions, (list, action) => {
            const usual = median(list)
            const near = list.filter((d) => Math.abs(d - usual) <= 0.1)
            const uses = usesOf[key]?.[action]?.length
            return list.length >= 8 &&
              near.length >= 0.8 * list.length &&
              near.length >= 0.15 * uses
              ? usual
              : undefined
          })
        ),
      },
    ])
  )
}

/** Seconds. A longer break between the hits of an attack starts another one */
const BREAK = 2
/** Seconds. Hits of one attack that share a name follow each other sooner */
const REPEAT = 0.3
/** Seconds from the last hit of an attack to the next input, at most */
const RECOVERY = 0.3

/**
 * Presses of a member whose logs have none, such as Kafka. The hits carry the
 * skill, and numbers like `Attack Rush #03` show where an attack starts again.
 * @param hits Of the member
 * @param triggers When the member switched in or paid for something
 */
function castsFromHits(hits, rows, triggers) {
  // Rows that a sheet adds belong to no listed ability.
  const listed = hits.filter((h) => rows[h.skill_id][0].ability)
  const found = [
    ...groupBy(listed, (h) => h.client_name.replace(/ #.*/, '')).values(),
  ].flatMap((own) => {
    /** Names that every use of the attack has once */
    const single = new Set(
      [...groupBy(own, (h) => h.client_name)].flatMap(([name, list]) =>
        list.every((h, i) => !i || h.time_s - list[i - 1].time_s > REPEAT)
          ? [name]
          : []
      )
    )
    const attacks = []
    let seen = new Set()
    for (const h of own) {
      const last = attacks.at(-1)
      const isNew = !last || h.time_s - last.at(-1).time_s > BREAK
      if (isNew) {
        attacks.push([h])
        seen = new Set()
      } else if (seen.has(h.client_name)) {
        // It starts again after the longest break since the last single hit.
        const from = last.findLastIndex((x) => single.has(x.client_name))
        const rest = [...last.slice(from), h]
        const breaks = rest.slice(1).map((x, i) => x.time_s - rest[i].time_s)
        const at = from + 1 + breaks.indexOf(Math.max(...breaks))
        attacks.push([...last.splice(at), h])
        seen = new Set()
      } else last.push(h)
      if (single.has(h.client_name)) seen.add(h.client_name)
    }
    return attacks
  })
  const casts = found
    .map((own) => {
      const { skill_id, time_s } = own[0]
      const { ability, terms } = rows[skill_id][0]
      const { Name } = ability.Param.find((p) => p.Param?.[skill_id]) ?? {}
      const [part] = /^\d\w\w-Hit/.exec(Name) ?? []
      return {
        first: time_s,
        last: own.at(-1).time_s,
        landed: own,
        member: own[0].attacker,
        skill_id: Number(terms[0].skillId),
        ability: [ability.Name, part].filter(Boolean).join(' '),
      }
    })
    .sort((a, b) => a.first - b.first)
  for (const [i, cast] of casts.entries())
    cast.trigger = triggers.findLast(
      (time) => time <= cast.first && !(time <= casts[i - 1]?.first)
    )
  for (const same of groupBy(casts, (c) => c.ability).values()) {
    const leads = same.flatMap(({ first, trigger }) =>
      first - trigger < 1 ? [first - trigger] : []
    )
    const lead = leads.length >= 3 ? median(leads) : 0.1
    for (const c of same) c.time_s = c.first - lead
  }
  casts.sort((a, b) => a.time_s - b.time_s)
  return casts.map(({ first: _, trigger: __, last, ...cast }, i) => ({
    ...cast,
    end_s: Math.min(last + RECOVERY, casts[i + 1]?.time_s ?? 1e9),
  }))
}

const followId = (last, cast) => `${last.action} ${cast.action}`

/** Which place every cast has in a row of the same action. See `Chance` */
export function placesOf(casts) {
  const places = new Map()
  for (const own of groupBy(casts, (c) => c.key).values()) {
    const goesInto = (a, b) =>
      a &&
      b &&
      goesOnWith(`${a.key}.${a.action}`, `${b.key}.${b.action}`) &&
      a.lasts !== undefined &&
      ms(b.at - a.at - a.lasts) <= rowGapMs
    for (const [i, cast] of own.entries())
      places.set(
        cast,
        placeInRow(goesInto(own[i - 1], cast), goesInto(cast, own[i + 1]))
      )
  }
  return places
}

/** Longest pause between two parts of an action, in seconds */
const PART_GAP = 1.2

/** How many hits of each name an action has */
const countsOf = (hits) =>
  [...groupBy(hits, (h) => h.client_name)].map(([name, found]) => [
    name,
    found.length,
  ])

/**
 * Some actions are listed in parts. A part goes on where the one before it
 * stopped, while a repeated action starts again.
 * @param pause Between the two, in seconds
 * @param uses The usual hits of this action, from `readHabits`
 */
function goesOn(first, second, pause, uses) {
  if (!first.length || !second.length || pause > PART_GAP) return false
  const isHeavy = (h) => h.heavy
  const after = new Map(countsOf(second))
  const both = countsOf([...first, ...second])
  // The first part stops before the hit that ends the action.
  const isOpen =
    !first.some(isHeavy) || !first.every((h) => after.has(h.client_name))
  if (
    isOpen &&
    uses.some((use) => {
      const most = new Map(use)
      return both.every(([name, count]) => count <= (most.get(name) ?? 0))
    })
  )
    return true
  if (first.some((h) => after.has(h.client_name))) return false
  // Others alternate between two attacks. Most actions end with a heavy hit.
  return pause <= 0.1 || (!first.some(isHeavy) && second.some(isHeavy))
}

/**
 * Every action that a fight's members performed, with the hits it caused
 * @param elsewhere What other fights tell, from `readHabits`
 */
export function readCasts(file, elsewhere = {}) {
  const run = basename(file, '.json')
  const { log, table } = readLog(file)
  // Several parts of a boss would count one attack more than once.
  const all = table('hits').filter(
    (h) => (h.damage > 0 || h.daze > 0) && h.time_s >= 0
  )
  const target = [...groupBy(all, (h) => h.target)].sort(
    (a, b) => b[1].length - a[1].length
  )[0]?.[0]
  const names = new Map()
  for (const { attacker, skill_id } of all)
    if (skillOwner(skill_id)) names.set(attacker, skillOwner(skill_id))
  const switches = readSwitches(table)
  const resources = table('resourceEvents')
  const skillStarts = table('skillStarts')
  const switched = switches.length > 2
  const activeAt = (time) =>
    switches.findLast((s) => s.time_s <= time && names.has(s.member))?.member
  const onTarget = all.filter((h) => h.target === target)
  const named = byOwnHits(
    table('casts')
      .filter((c) => c.time_s >= 0)
      .map(rename),
    onTarget
  ).filter(
    (c) =>
      c.ability &&
      !/unconfirmed/.test(c.ability) &&
      !neverPressed.test(c.ability)
  )
  // Some logs list no presses. Their parries alone aren't a fight.
  const listed = named.length
    ? withParries(
        withRemiellesAssist(withoutCyclones(named, onTarget), onTarget),
        onTarget,
        switches
      )
    : []
  const pressOrder = [...listed].sort((a, b) => a.time_s - b.time_s)
  const casts = []
  const assigned = {}
  /** Hits without an action, by Agent */
  const others = {}
  const starts = {}
  const uses = {}
  const follows = {}
  for (const [name, key] of names) {
    const rows = skillRows(key)
    const torches = key === 'Sunbringer' ? specialTorches(listed, name) : []
    const isSpecial = ({ ability, time_s }) =>
      /Torch of Eternal Day$/.test(ability) &&
      torches.some((t) => time_s >= t.from && time_s <= t.to)
    const mostly = all.filter(
      (h) =>
        h.attacker === name &&
        !isSpecial(h) &&
        h.target === target &&
        rows[h.skill_id] &&
        // The simulation starts these by itself.
        !isFromKit(key, rows[h.skill_id][0].name)
    )
    const own = key === 'Roxy' ? withoutExtraStorms(mostly) : mostly
    const pressed = listed.filter(
      (c) =>
        c.member === name && skillOwner(c.skill_id) === key && !isSpecial(c)
    )
    const mine = (
      pressed.length || !switched || !listed.length
        ? pressed
        : castsFromHits(
            own,
            rows,
            [
              ...switches.filter((s) => s.member === name),
              ...resources.filter(
                (r) =>
                  r.member === name &&
                  /^(Energy|Decibels)$/.test(r.resource) &&
                  r.change <= -5
              ),
            ]
              .map((x) => x.time_s)
              .sort((a, b) => a - b)
          )
    )
      .sort((a, b) => a.time_s - b.time_s)
      // The log can list the end of an action as another one of the same name.
      .reduce((merged, c) => {
        const last = merged.at(-1)
        if (
          last?.ability === c.ability &&
          c.time_s - last.end_s <= 2 * FRAME &&
          /AbilityCustomEvent/.test(c.activated_by)
        )
          last.end_s = c.end_s
        else merged.push({ ...c })
        return merged
      }, [])
      .map((c) => ({
        run,
        version: log.gameVersion,
        key,
        action: nameToKey(c.ability),
        name: c.ability.replace(/\s+/g, ' '),
        skillId: c.skill_id,
        at: c.time_s,
        // Some ends are missing, or belong to something much later.
        lasts:
          c.end_s === null || c.end_s - c.time_s > 30
            ? undefined
            : c.end_s - c.time_s,
        /** Unknown in logs without switches */
        byPlayer: switched ? activeAt(c.time_s + 0.1) === name : undefined,
        hits: [...(c.landed ?? [])],
        /** From its hits, so it is complete */
        ...(c.landed && { rebuilt: true }),
      }))
    if (!mine.length) continue
    for (const cast of mine) {
      if (!/^Ultimate/.test(cast.action) || !(cast.lasts < ENDS_AT_ONCE))
        continue
      const inputs = [
        ...mine.map((c) => c.at),
        ...switches.flatMap((s) => (s.member === name ? [] : [s.time_s])),
      ].filter((at) => at - cast.at > ENDS_AT_ONCE)
      const lasts = Math.min(...inputs) - cast.at
      cast.lasts = lasts < REACH ? lasts : undefined
    }
    // Without switches, only what goes on from the latest press of anyone is sure
    // to come from the member on the field.
    const isActive = (time) => {
      if (switched) return activeAt(time) === name
      const latest = pressOrder.findLast((c) => c.time_s <= time)
      return latest?.member === name && time - latest.end_s <= 0.5
    }
    if (switched) starts[key] = startsOf(mine, own)
    const missing = missingCasts(
      mine,
      own,
      starts,
      elsewhere,
      isActive,
      (time) =>
        skillStarts.some(
          (s) =>
            s.member === name &&
            Math.abs(s.time_s - time) <= 0.1 &&
            !mine.some((c) => Math.abs(c.at - s.time_s) <= 0.1)
        )
    ).map((c) => (switched ? c : { ...c, byPlayer: undefined }))
    // The log can list the end of an action that it misses.
    const isEnd = (c) =>
      missing.some(
        (m) =>
          m.action === c.action &&
          c.at > m.at &&
          c.at < m.at + (m.lasts ?? 0) - FRAME
      )
    mine.splice(0, mine.length, ...mine.filter((c) => !isEnd(c)), ...missing)
    mine.sort((a, b) => a.at - b.at)
    // After a switch, the previous member finishes what the player started.
    for (const [i, cast] of mine.entries()) {
      const last = mine[i - 1]
      if (!last?.byPlayer || last.lasts === undefined) continue
      const after = cast.at - last.at
      const usual = elsewhere[key]?.delays[followId(last, cast)]
      if (after - last.lasts <= 0.5 || Math.abs(after - usual) <= 0.1)
        cast.byPlayer = true
    }
    for (const [i, cast] of mine.entries()) {
      cast.swap = switches.find(
        (s) =>
          s.member !== name &&
          s.time_s > cast.at &&
          s.time_s <
            Math.min(
              cast.at + REACH,
              mine[i + 1]?.at ?? Number.POSITIVE_INFINITY
            )
      )?.time_s
      // Chain Attacks of some kits need no switch.
      cast.switchedIn = switched
        ? switches.some(
            (s) => s.member === name && Math.abs(s.time_s - cast.at) < 0.35
          )
        : undefined
      // Seconds since the player switched here, for the first action after that
      const entered = switches.findLast((s) => s.time_s <= cast.at + SAME)
      if (
        switched &&
        entered?.member === name &&
        !(mine[i - 1]?.at > entered.time_s - SAME)
      )
        cast.lead = Math.max(0, cast.at - entered.time_s)
      // The game can take them a moment before the action is listed.
      cast.paidDecibels = resources.some(
        (r) =>
          r.member === name &&
          r.resource === 'Decibels' &&
          r.change < -1400 &&
          Math.abs(r.time_s - cast.at) <
            (r.source?.startsWith(cast.name) ? 4 : 1.5)
      )
      cast.spent = Object.fromEntries(
        [...groupBy(resources, (r) => r.resource)].flatMap(([key, events]) => {
          // The game can take a cost a moment before it lists the action.
          const from = (c, r) =>
            c.at - (c.name && r.source?.startsWith(c.name) ? 0.5 : FRAME)
          const next = mine[i + 1]
          const spent = events.filter(
            (r) =>
              r.member === name &&
              r.change <= -5 &&
              r.time_s >= from(cast, r) &&
              r.time_s < cast.at + REACH - FRAME &&
              !(next && r.time_s >= from(next, r))
          )
          // Some logs repeat a named cost, or a multiple of it, without a name.
          const isNamed = (r) => / cost\)$/.test(r.source ?? '')
          const own = spent.filter(
            (r) =>
              isNamed(r) ||
              !spent.some(
                (n) =>
                  isNamed(n) &&
                  n.time_s === r.time_s &&
                  Number.isInteger(
                    Math.round((100 * r.change) / n.change) / 100
                  )
              )
          )
          return own.length ? [[key, own.map((r) => -r.change)]] : []
        })
      )
    }
    const byAction = groupBy(mine, (c) => c.action)
    const latest = (list, time) =>
      list.findLast((c) => c.at <= time + FRAME && c.at > time - REACH)
    const loose = []
    const given = new Set(mine.flatMap((c) => c.hits))
    for (const h of own.filter((h) => !given.has(h))) {
      const cast = latest(byAction.get(nameToKey(h.ability)) ?? [], h.time_s)
      if (cast) cast.hits.push(h)
      else loose.push(h)
    }
    // Some hits carry another name than their action. Give them to the action
    // that they always follow after the same time.
    for (const group of groupBy(loose, (h) => h.client_name).values()) {
      let best
      for (const list of byAction.values()) {
        const found = group.map((h) => latest(list, h.time_s))
        if (found.some((c) => !c)) continue
        const firsts = [...groupBy(group, (h) => latest(list, h.time_s))].map(
          ([cast, hits]) => hits[0].time_s - cast.at
        )
        if (firsts.length < 3 || firsts.length < 0.8 * list.length) continue
        const mid = median(firsts)
        const spread = median(firsts.map((f) => Math.abs(f - mid)))
        if (spread <= 2 * FRAME && (!best || mid < best.mid))
          best = { mid, list }
      }
      if (best) for (const h of group) latest(best.list, h.time_s).hits.push(h)
    }
    follows[key] = Object.fromEntries(
      [...groupBy(loose, (h) => h.client_name)].map(([hit, group]) => {
        const after = {}
        for (const [cast, [first]] of groupBy(group, (h) =>
          latest(mine, h.time_s)
        ))
          if (cast) (after[cast.action] ??= []).push(first.time_s - cast.at)
        return [hit, after]
      })
    )
    // Others follow several actions and are never listed themselves, such as
    // Promeia's Merciless Judgment.
    const known = new Set(mine.flatMap((c) => c.hits))
    const left = loose.filter(
      (h) =>
        !known.has(h) &&
        !byAction.has(nameToKey(h.ability)) &&
        // The player presses these.
        !/^Assist Follow-Up/.test(h.ability)
    )
    for (const group of groupBy(left, (h) => h.client_name).values()) {
      const byCast = groupBy(group, (h) => latest(mine, h.time_s))
      for (const list of byAction.values()) {
        const least = Math.max(4, 0.6 * list.length)
        const after = (c) => byCast.get(c)[0].time_s - c.at
        const followed = list.filter((c) => byCast.has(c))
        if (followed.length < least) continue
        const mid = median(followed.map(after))
        const steady = followed.filter(
          (c) => Math.abs(after(c) - mid) <= 3 * FRAME
        )
        if (steady.length < least) continue
        for (const c of steady) c.hits.push(...byCast.get(c))
      }
    }
    // One fight can be too short to tell. Take what the others show.
    const linked = new Set(mine.flatMap((c) => c.hits))
    for (const [hit, group] of groupBy(
      loose.filter(
        (h) => !linked.has(h) && !/^Assist Follow-Up/.test(h.ability)
      ),
      (h) => h.client_name
    ))
      for (const [cast, hits] of groupBy(group, (h) =>
        latest(mine, h.time_s)
      )) {
        const usual = elsewhere[key]?.follows[hit]?.[cast?.action]
        if (Math.abs(hits[0].time_s - cast?.at - usual) <= 0.15)
          cast.hits.push(...hits)
      }
    const placed = new Set(mine.flatMap((c) => c.hits))
    others[key] = own
      .filter((h) => !placed.has(h))
      .map((h) => hitOf(rows, h, h.time_s))
    for (const c of mine)
      ((uses[key] ??= {})[c.action] ??= []).push(countsOf(c.hits))
    const whole = mine.reduce((merged, c) => {
      const last = merged.at(-1)
      if (
        last?.action === c.action &&
        !c.rebuilt &&
        last.lasts !== undefined &&
        goesOn(
          last.hits,
          c.hits,
          Math.abs(c.at - last.at - last.lasts),
          elsewhere[key]?.uses[c.action] ?? []
        )
      ) {
        last.lasts =
          c.lasts === undefined ? undefined : c.at + c.lasts - last.at
        last.hits.push(...c.hits)
        last.swap ??= c.swap
        last.spent = { ...c.spent, ...last.spent }
      } else merged.push(c)
      return merged
    }, [])
    for (const [i, cast] of whole.entries()) {
      if (whole[i + 1]) cast.next = whole[i + 1].at - cast.at
      const seen = new Map()
      cast.hits = cast.hits
        .sort((a, b) => a.time_s - b.time_s)
        .map((h) => {
          const nth = (seen.get(h.client_name) ?? 0) + 1
          seen.set(h.client_name, nth)
          return {
            id: `${h.client_name} (${nth})`,
            ...hitOf(rows, h, h.time_s - cast.at),
          }
        })
    }
    casts.push(...whole)
    assigned[key] =
      whole.reduce((sum, c) => sum + c.hits.length, 0) / own.length
  }
  const stuns = []
  for (const { event, time_s } of table('stunTimer')) {
    if (event === 'start') stuns.push({ from: time_s, to: time_s })
    if (event === 'end' && stuns.length) stuns.at(-1).to = time_s
  }
  // Older logs only have the Daze, which falls to 0 during a Stun.
  if (!stuns.length)
    for (const { change, from_s, to_s, daze_to, max_daze } of table(
      'enemyDaze'
    ))
      if (change === 'rise' && daze_to >= max_daze)
        stuns.push({ from: to_s, to: to_s })
      else if (change === 'fall' && from_s >= stuns.at(-1)?.to)
        stuns.at(-1).to = to_s
  return {
    casts,
    assigned,
    others,
    stuns,
    starts,
    uses,
    follows,
    seconds: log.durationSeconds,
  }
}
