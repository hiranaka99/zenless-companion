// Shared by the scripts that read recorded fights. See docs/rotations.md.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { nameToKey } from '@zenless-companion/common/util'
import { getHitRows } from '@zenless-companion/zzz/dm'
import remielle from '@zenless-companion/zzz/stats/char/Remielle'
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

export function readLog(file) {
  const log = JSON.parse(readFileSync(file, 'utf8'))
  assert.equal(log.format, 'combat-log/2')
  /** The rows of a column table as objects, with their indexed values resolved */
  function table(name) {
    // An empty table can be a plain list.
    const { columns = [], values = {}, rows = [] } = log[name] ?? {}
    return rows.map((row) =>
      Object.fromEntries(
        columns.map((column, i) => {
          const value =
            Array.isArray(values[column]) && row[i] !== null
              ? values[column][row[i]]
              : row[i]
          return [
            column,
            column === 'skill_id' ? (sameSkill[value] ?? value) : value,
          ]
        })
      )
    )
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
  return {
    skillId: h.skill_id,
    row: row.name,
    share: hitShare(row, h.skill_id, h.hit_split, 12),
    split: h.hit_split,
    // The part of ATK, HP or DEF that the hit deals at Lv. 12
    power: h.hit_split * mult(term, 12),
    sharpness: Number(h.sharpness_gained) || 0,
    stunned:
      h.during_stun === 'Yes' || h.during_stun === 1 || h.during_stun === true,
    heavy: Boolean(h.heavy),
    at,
  }
}

/** Seconds from a switch to its parry, and on to the next input. Medians */
const PARRY = 0.18
const AFTER_PARRY = 0.64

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
      if (h.time_s - listed.time_s < 1.5) return []
      if (!(from > listed.time_s + 0.5)) waits.add(listed)
    }
    const time_s = Math.max(
      h.time_s - from < 1 ? from : h.time_s - PARRY,
      listed?.time_s ?? 0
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
  return [...casts.filter((c) => !waits.has(c)), ...found]
}

/** Every action that a fight's members performed, with the hits it caused */
export function readCasts(file) {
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
  const switched = switches.length > 2
  const activeAt = (time) =>
    switches.findLast((s) => s.time_s <= time && names.has(s.member))?.member
  const listed = withParries(
    table('casts').filter(
      (c) => c.time_s >= 0 && c.ability && !/unconfirmed/.test(c.ability)
    ),
    all.filter((h) => h.target === target),
    switches
  )
  const casts = []
  const assigned = {}
  /** Hits without an action, by Agent */
  const others = {}
  for (const [name, key] of names) {
    const rows = skillRows(key)
    const mine = listed
      .filter((c) => c.member === name && skillOwner(c.skill_id) === key)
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
        hits: [],
      }))
    if (!mine.length) continue
    // After a switch, the previous member finishes what the player started.
    for (const [i, cast] of mine.entries()) {
      const last = mine[i - 1]
      if (last?.byPlayer && cast.at - last.at - (last.lasts ?? 0) <= 0.1)
        cast.byPlayer ||= last.lasts !== undefined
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
          const spent = events.filter(
            (r) =>
              r.member === name &&
              r.change <= -5 &&
              r.time_s >= cast.at - FRAME &&
              r.time_s <
                Math.min(
                  cast.at + REACH,
                  mine[i + 1]?.at ?? Number.POSITIVE_INFINITY
                ) -
                  FRAME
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
    const own = all.filter(
      (h) => h.attacker === name && h.target === target && rows[h.skill_id]
    )
    const byAction = groupBy(mine, (c) => c.action)
    const latest = (list, time) =>
      list.findLast((c) => c.at <= time + FRAME && c.at > time - REACH)
    const loose = []
    for (const h of own) {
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
    const placed = new Set(mine.flatMap((c) => c.hits))
    others[key] = own
      .filter((h) => !placed.has(h))
      .map((h) => hitOf(rows, h, h.time_s))
    // Some actions are listed in parts. A part has other hits than the one
    // before it, while a repeated action has the same.
    const namesOf = (c) => new Set(c.hits.map((h) => h.client_name))
    const whole = mine.reduce((merged, c) => {
      const last = merged.at(-1)
      if (
        last?.action === c.action &&
        last.lasts !== undefined &&
        Math.abs(c.at - last.at - last.lasts) <= 0.1 &&
        last.hits.length &&
        c.hits.length &&
        namesOf(last).isDisjointFrom(namesOf(c))
      ) {
        last.lasts =
          c.lasts === undefined ? undefined : c.at + c.lasts - last.at
        last.hits.push(...c.hits)
        last.swap ??= c.swap
        last.spent = { ...c.spent, ...last.spent }
      } else merged.push(c)
      return merged
    }, [])
    for (const cast of whole) {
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
  return { casts, assigned, others, stuns, seconds: log.durationSeconds }
}
