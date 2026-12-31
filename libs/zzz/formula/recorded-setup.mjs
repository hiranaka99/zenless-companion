// Work out the builds behind a recorded fight. The log names the modifiers that
// gear and Mindscape Cinemas attach to their owner when the fight starts.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { nameToKey } from '@zenless-companion/common/util'
import { allBangbooKeys } from '@zenless-companion/zzz/consts'
import {
  groupBy,
  mult,
  readLog,
  skillKeys,
  skillOwner,
  skillRows,
} from './combat-log.mjs'
import { own } from './src'
import { attackingBangboos, bangbooAttacks } from './src/combat/bangboo'
import { recordedSquad } from './src/combat/testRecording'

const idMap = (path) => JSON.parse(readFileSync(`libs/zzz/dm/${path}`, 'utf8'))
const wengines = idMap('src/dm/wengine/wengineIdMap.json')
const discs = idMap('src/dm/disc/discIdMap.json')
const agents = new Map(
  Object.values(idMap('src/dm/character/characterIdMap.json')).map((key) => [
    key.toLowerCase(),
    key,
  ])
)
/** The Mindscape of each file with an effect. The others add skill levels. */
const mindscapes = [1, 2, 4, 6]
/** Mindscape 6 without a file, by what only it gives a hit */
const sixth = {
  Grace: (h) => h.stronger,
  PanYinhu: (h) =>
    h.attacker_stat_sources?.includes(
      'Attack_TieShanKao_TeamBuff_Modifier (Pan Yinhu) 720'
    ),
}

/** The initial stats of the log: its column, and what makes it a fraction */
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

/**
 * Read each skill level off the recorded multipliers. One level must fit all
 * those that the game data can explain.
 * @returns the levels that fit, by Agent and skill
 */
export function skillLevels(hits, rowsOf) {
  const levels = {}
  for (const h of hits) {
    const [row] = rowsOf[h.skill_id] ?? []
    if (!row || !h.hit_split || !h.scaling_value) continue
    const term = row.terms.find((t) => t.skillId === String(h.skill_id))
    const recorded =
      (h.base_damage - (h.added_damage ?? 0)) /
      h.scaling_value /
      h.hit_split /
      (h.stronger?.power ?? 1)
    const fits = Array.from({ length: 16 }, (_, i) => i + 1).filter(
      (level) => Math.abs(mult(term, level) / recorded - 1) < 1e-3
    )
    // Kits can raise a multiplier, and test versions had other ones.
    if (!fits.length) continue
    levels[row.key] ??= {}
    const known = levels[row.key][row.skill]
    const both = known ? known.filter((l) => fits.includes(l)) : fits
    assert(
      both.length,
      `No common ${row.skill} level for ${row.key} ${row.name}`
    )
    levels[row.key][row.skill] = both
  }
  return levels
}

/**
 * Levels as Companion stores them. Mindscapes 3 and 5 each add two to those of
 * the hits. A skill that no hit tells the level of is at its highest.
 */
export const ownSkillLevels = (levels, mindscape) => {
  const added = mindscape >= 5 ? 4 : mindscape >= 3 ? 2 : 0
  return Object.fromEntries(
    Object.values(skillKeys).map((skill) => {
      const recorded = levels?.[skill]?.[0]
      return [skill, recorded === undefined ? 12 : recorded - added]
    })
  )
}

/** Gear that depends on the boss's HP. In 134
 * recorded fights, more than 88% of its 3.3 billion were left at the end. */
const highHp = { PreciousFossilizedCore: ['enemyHpGE50', 'enemyHpGE75'] }

/**
 * The Discs aren't recorded. Add what they must give to reach the stats that
 * the game reported before the fight.
 * @param nameOf The name of a member in the log
 */
export function addDiscStats(squad, startingStats, nameOf) {
  const bare = recordedSquad(squad, 'avg')
  for (const member of squad.members) {
    const start = startingStats.find((s) => s.member === nameOf(member.key))
    const view = bare.withTag({
      src: member.key,
      dst: member.key,
      preset: 'preset0',
    })
    member.initial = Object.fromEntries(
      Object.entries(statOf).flatMap(([stat, [column, scale]]) =>
        start[column] != null && own.initial[stat]
          ? [
              [
                stat,
                start[column] / scale - view.compute(own.initial[stat]).val,
              ],
            ]
          : []
      )
    )
  }
}

/** What a list of sources such as `Stat 0.3 (sum) = A 0.1 + B 0.2` gives a stat */
const sourcedValue = (sources, stat) =>
  Number(
    (sources ?? '')
      .split('; ')
      .find((part) => part.startsWith(`${stat} `))
      ?.split(' ')[1] ?? 0
  )

/** The DMG Bonus of an attribute that a member has without any effect */
function lastingDmg(hits, element, suffix) {
  const stat = `AddedDamageRatio_${suffix}`
  /** What a part of the member's stats gives each hit, if the log lists it */
  const given = (pattern, read) =>
    hits.flatMap((h) => {
      const list = (h.hit_modifier_sources ?? '').split('; ')
      const value = pattern.exec(
        list.find((part) => part.startsWith(`${stat} `)) ?? ''
      )?.[1]
      // Some logs leave out the element. Anomalies list their bonuses in another
      // way.
      return value &&
        (h.element ?? element) === element &&
        h.skill_id !== 'anomaly'
        ? [Number(read(Number(value), h).toFixed(3))]
        : []
    })
  const own = given(
    /attacker's own stat (-?[\d.]+)/,
    (value, h) => value - sourcedValue(h.attacker_stat_sources, stat)
  )
  if (own.length)
    return [...groupBy(own, (value) => value)].sort(
      (a, b) => b[1].length - a[1].length
    )[0][0]
  // Bullets can keep the stats from when they were fired, with some buffs.
  const fired = given(/hit's snapshot \([^)]*\) (-?[\d.]+)/, (value) => value)
  return fired.length ? Math.min(...fired) : 0
}

/** The numbers in the text of a W-Engine that its Phase changes, by Phase */
function phaseNumbers(weapon) {
  const { Talents } = JSON.parse(
    readFileSync(`libs/zzz/dm/HakushinData/weapon/${weapon}.json`, 'utf8')
  )
  const numbers = Object.values(Talents).map(({ Desc }) =>
    [...Desc.replace(/<[^>]*>/g, '').matchAll(/\d+(\.\d+)?/g)].map(([n]) =>
      Number(n)
    )
  )
  return numbers.map((own) =>
    own.filter((_, i) => new Set(numbers.map((n) => n[i])).size > 1)
  )
}

/**
 * The Phase whose text gives the most of the values that the W-Engine added to
 * the stats in a fight
 * @returns undefined if the values fit several Phases or none
 */
function phaseOf(weapon, name, hits) {
  // Buffs that grow start with the value of one stack.
  const least = {}
  const lists = [
    'attacker_stat_sources',
    'hit_modifier_sources',
    'target_stat_sources',
  ].flatMap((column) => [...new Set(hits.map((h) => h[column] ?? ''))])
  for (const part of lists.flatMap((list) => list.split('; ')))
    for (const [, source, value] of part.matchAll(
      /[=+] ([^=+]*) (-?[\d.]+)(?= \+|$)/g
    )) {
      if (!source.includes(weapon) || !source.endsWith(`(${name})`)) continue
      const id = `${part.split(' ')[0]} ${source}`
      const size = Math.abs(Number(value))
      if (size) least[id] = Math.min(least[id] ?? size, size)
    }
  const votes = phaseNumbers(weapon).map(
    (numbers) =>
      Object.values(least).filter((value) =>
        numbers.some(
          (n) => Math.abs(n / 100 - value) < 1e-3 || Math.abs(n - value) < 1e-3
        )
      ).length
  )
  const most = Math.max(...votes)
  return most && votes.filter((v) => v === most).length === 1
    ? votes.indexOf(most) + 1
    : undefined
}

/** The attribute of each element in the log, and what its stats call it */
const elements = {
  Physical: ['physical', 'Physics'],
  Fire: ['fire', 'Fire'],
  Ice: ['ice', 'Ice'],
  Electric: ['electric', 'Elec'],
  Ether: ['ether', 'Ether'],
  Wind: ['wind', 'Wind'],
}

/** Which Bangboo the squad had, if its attacks can be simulated */
export function recordedBangboo(hits) {
  return attackingBangboos.find((key) =>
    hits.some((h) => `${h.skill_id}`.startsWith(bangbooAttacks[key].id))
  )
}

/**
 * The squad of a fight as `recordedSquad` takes it, without the stats of the
 * Discs, or the reasons why the log can't tell
 */
export function readSetup(file) {
  const { log, table } = readLog(file)
  const problems = []
  /** What the log doesn't tell */
  const assumed = []
  const hits = table('hits').filter((h) => h.damage > 0)
  // Robin is also the name of a Bangboo.
  const byBangboo = (h) => /^5[34]\d{5}$/.test(h.skill_id)
  const names = [
    ...new Set(hits.filter((h) => !byBangboo(h)).map((h) => h.attacker)),
  ]
  const keyOf = {}
  for (const name of names) {
    const key = agents.get(nameToKey(name).toLowerCase())
    if (key) keyOf[name] = key
  }
  // Agents that Companion doesn't have, and Bangboo
  const strangers = names.filter(
    (name) =>
      !keyOf[name] &&
      hits.some(
        (h) =>
          h.attacker === name &&
          h.skill_id > 1e6 &&
          h.skill_id < 2e6 &&
          !skillOwner(h.skill_id)
      )
  )
  for (const name of strangers) problems.push(`unknown Agent: ${name}`)
  const spans = table('buffSpans')
  if (Object.keys(keyOf).length !== 3 && !strangers.length)
    problems.push(`${Object.keys(keyOf).length} Agents`)

  const rowsOf = Object.assign({}, ...Object.values(keyOf).map(skillRows))
  let levels = {}
  try {
    levels = skillLevels(
      hits.filter((h) => keyOf[h.attacker]),
      rowsOf
    )
  } catch (error) {
    // The multipliers of a test version can differ from the released ones.
    problems.push(error.message)
  }
  // The log lists the starting stats in the order of the squad. Dialyn's extra
  // DMG depends on who is before her.
  const place = (name) =>
    log.startingStats.findIndex(({ member }) => member === name)
  const inOrder = Object.entries(keyOf).sort(([a], [b]) => place(a) - place(b))
  const members = inOrder.map(([name, key]) => {
    const attached = spans
      .filter((s) => s.holder === name && s.buff?.endsWith(` (${name})`))
      .map((s) => s.buff)
    const ids = (pattern) => [
      ...new Set(attached.flatMap((buff) => pattern.exec(buff)?.[1] ?? [])),
    ]
    const [weapon, ...more] = ids(/^Weapon_Ability_(\d{5}) \(default/)
    if (!weapon || more.length) problems.push(`W-Engine of ${key}`)
    else if (!wengines[weapon]) problems.push(`unknown W-Engine: ${weapon}`)
    const sets = Object.fromEntries([
      ...ids(/^Suit_Ability_502(\d{5}) \(default/).map((id) => [discs[id], 2]),
      // Some logs only list what a set gives the squad.
      ...ids(
        /^Suit_Ability_504(\d{5}) (?:\(default|BuffModifier_Provider)/
      ).map((id) => [discs[id], 4]),
    ])
    if ('undefined' in sets || !Object.values(sets).includes(4))
      problems.push(`Drive Discs of ${key}`)
    const effects = ids(/_Talent_?0?([1-4])\w* \(default/).map(
      (n) => mindscapes[n - 1]
    )
    const highest = Math.max(
      0,
      ...Object.values(levels[key] ?? {}).flatMap((fits) => fits[0])
    )
    const mindscape = Math.max(
      0,
      ...effects,
      highest > 14 ? 5 : highest > 12 ? 3 : 0,
      sixth[key] && hits.some(sixth[key]) ? 6 : 0
    )
    const own = hits.filter((h) => h.attacker === name)
    const phase = wengines[weapon] && phaseOf(weapon, name, hits)
    if (!phase) assumed.push(`Phase of ${key}`)
    const lasting = Object.entries(elements)
      .map(([element, [attribute, suffix]]) => [
        attribute,
        lastingDmg(own, element, suffix),
      ])
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1])
    return {
      key,
      mindscape,
      potential: attached.some((buff) => /_Upgrade_?0?\d|_Awaken_/.test(buff))
        ? 6
        : 0,
      wengine: {
        key: wengines[weapon],
        // Most testers have S-Rank ones at Phase 1 and the others at Phase 5.
        phase: phase ?? (weapon?.[1] === '4' ? 1 : 5),
      },
      sets,
      skills: ownSkillLevels(levels[key], mindscape),
      ...(lasting.length && { dmg_: lasting[0] }),
    }
  })
  const bangboo = recordedBangboo(hits)
  return {
    problems,
    assumed,
    keyOf,
    bangboo,
    squad: {
      enemy: { def: 952.8, stun: 1.5 },
      members,
      // Companion only has the effects of these.
      ...(allBangbooKeys.includes(bangboo) && { bangboo }),
      held: members.flatMap(({ key, wengine }) =>
        (highHp[wengine.key] ?? []).map((name) => [wengine.key, key, name, 1])
      ),
    },
    startingStats: log.startingStats,
  }
}

/** How far below the recorded stats a build may be without its Discs */
const tolerance = 0.01

/**
 * Add the stats of the Discs to a squad from `readSetup`. Its formula sheets
 * have to be loaded.
 * @returns the reasons why the gear can't be right, if there are any
 */
export function completeSetup({ squad, keyOf, startingStats }) {
  const names = Object.fromEntries(
    Object.entries(keyOf).map(([name, key]) => [key, name])
  )
  // The sets are part of the DMG Bonus that the log lists.
  const bare = recordedSquad(
    {
      ...squad,
      members: squad.members.map((m) => ({ ...m, dmg_: undefined })),
    },
    'avg'
  )
  for (const member of squad.members) {
    if (!member.dmg_) continue
    const [attribute, value] = member.dmg_
    const known = bare
      .withTag({ src: member.key, dst: member.key, preset: 'preset0' })
      .compute(own.initial.dmg_[attribute]).val
    member.dmg_ = [attribute, Math.max(0, value - known)]
  }
  addDiscStats(squad, startingStats, (key) => names[key])
  return squad.members.flatMap(({ key, initial }) => {
    const start = startingStats.find((s) => s.member === names[key])
    return Object.entries(initial).flatMap(([stat, value]) => {
      const [column, scale] = statOf[stat]
      const least =
        -tolerance * Math.max(start[column] / scale, scale > 1 ? 1 : 0)
      return value < least
        ? [`${stat} of ${key} is ${value.toFixed(3)} off`]
        : []
    })
  })
}
