import type { Preset, Read } from '@zenless-companion/game-opt/engine'
import {
  conditionVisitor,
  nonStackingTeamDataEntries,
} from '@zenless-companion/game-opt/engine'
import {
  allDiscSetKeys,
  type BangbooKey,
  type BangbooLevelKey,
  type CharacterKey,
  type DiscMainStatKey,
  type DiscSetKey,
  type DiscSubStatKey,
  getDiscMainStatVal,
  getDiscSubStatBaseVal,
  type WengineKey,
} from '@zenless-companion/zzz/consts'
import type { ICharacter, IDisc, IWengine } from '@zenless-companion/zzz/schema'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import {
  getWengineBaseStat,
  getWengineSecondStat,
} from '@zenless-companion/zzz/stats/wengine'
import { bangbooReach } from './bangbooReach'
import type { Calculator } from './calculator'
import { abloomSourceTeamData } from './data/char/abloomSource'
import { ariaAbloomTeamData } from './data/char/ariaAbloom'
import { ordinaryLuminizeTeamData } from './data/char/ordinaryLuminize'
import { seedVanguardTeamData } from './data/char/seedVanguard'
import { catsGazeTeamData } from './data/char/sunnaCatsGaze'
import { anomalyBuilderTeamData } from './data/common/anomalyBuilder'
import { vortexTeamData } from './data/common/vortexAttribution'
import type { Member, Tag, TagMapNodeEntries } from './data/util'
import {
  convert,
  enemyTag,
  getStatFromStatKey,
  own,
  ownBuff,
  ownTag,
  reader,
  teamBuff,
} from './data/util'

export function withPreset(
  preset: Preset,
  ...data: TagMapNodeEntries
): TagMapNodeEntries {
  return data.map(({ tag, value }) => ({
    tag: Object.freeze({ ...tag, preset }),
    value,
  }))
}
export function withMember(
  src: Member,
  ...data: TagMapNodeEntries
): TagMapNodeEntries {
  return data.map(({ tag, value }) => ({
    tag: Object.freeze({ ...tag, src }),
    value,
  }))
}

// withAll creates each entry on first use. Share only the wiring between
// sheets, never the levels, stats or counts supplied by a particular build.
const agg = reader.sheet('agg')
const charSheets = reader.withAll('sheet', [], (sheet) => [
  reader.sheet('char').reread(sheet),
  reader.sheet('iso').reread(sheet),
])
const equipment = reader.withAll('sheet', [], (sheet) => agg.reread(sheet))
const engineCounts = own.common.count.withAll('sheet', [], (count) =>
  count.add(1)
)
const discStats = convert(ownTag, { sheet: 'dyn', et: 'own' }).initial
const discCounts = ownBuff.common.count.withAll('sheet', [])
const dynamicStats = agg.with('qt', 'initial').reread(reader.sheet('dyn'))

export function charTagMapNodeEntries(data: ICharacter): TagMapNodeEntries {
  const {
    key,
    lvl,
    promotion,
    basic,
    dodge,
    special,
    chain,
    assist,
    core,
    mindscape,
    potential,
  } = own.char

  return [
    ...charSheets[data.key],

    key.add(data.key),
    lvl.add(data.level),
    basic.add(data.basic),
    dodge.add(data.dodge),
    special.add(data.special),
    chain.add(data.chain),
    assist.add(data.assist),
    core.add(data.core),
    promotion.add(data.promotion),
    mindscape.add(data.mindscape),
    potential.add(data.potential),

    // Default char
    ownBuff.base.crit_.add(0.05),
    ownBuff.base.crit_dmg_.add(0.5),
    ownBuff.base.laceration_dmg_.add(1.5),
  ]
}

export type WengineConfig = Pick<
  IWengine,
  'key' | 'level' | 'modification' | 'phase'
>

export type CandidateEquipment = {
  keys: readonly WengineKey[]
  fixed?: WengineConfig
  discSets: readonly DiscSetKey[]
}

/** Bind only the requested gear. Keep Search's dynamic stats between
 * W-Engine stats and set bonuses, in the original summation order. */
export function candidateEquipmentEntries(
  { keys, fixed, discSets }: CandidateEquipment,
  withDiscStats = false
): TagMapNodeEntries {
  return [
    ...(fixed
      ? wengineTagMapNodeEntries(fixed)
      : keys.map((key) => equipment[key])),
    // Use the same wildcard tag as the sets. A more specific initial-stat
    // entry would be visited after the sets, changing rounding.
    ...(withDiscStats ? [equipment.dyn] : []),
    ...discSets.map((key) => equipment[key]),
  ]
}

/** Previews can equip several W-Engines at once, each with its own stats. */
export function wengineStatEntries(
  key: WengineKey,
  level: number,
  modification: WengineConfig['modification']
): TagMapNodeEntries {
  return [
    own.wengine.wengineBase
      .sheet(key)
      .add(getWengineBaseStat(key, level, modification)),
    own.wengine.wengineSecond
      .sheet(key)
      .add(getWengineSecondStat(key, modification)),
  ]
}

export function wengineTagMapNodeEntries(
  wengInfo: WengineConfig | undefined
): TagMapNodeEntries {
  if (!wengInfo) return []
  return [
    equipment[wengInfo.key],
    engineCounts[wengInfo.key],
    own.wengine.lvl.add(wengInfo.level),
    own.wengine.modification.add(wengInfo.modification),
    own.wengine.phase.add(wengInfo.phase),
    ...wengineStatEntries(wengInfo.key, wengInfo.level, wengInfo.modification),
  ]
}

type BangbooConfig = { key: BangbooKey } & Record<BangbooLevelKey, number>

/**
 * A squad has one Bangboo. Every member reads its sheet as their own, so what
 * it does for one Agent depends on that Agent's conditionals and stats.
 * @param members The whole squad, for the condition of the Bangboo
 */
export function bangbooTagMapNodeEntries(
  bangboo: BangbooConfig | undefined,
  members: readonly CharacterKey[]
): TagMapNodeEntries {
  if (!bangboo) return []
  const { lvl, activeSkill, additionalAbility, reached } = own.bangboo
  return [
    equipment[bangboo.key],
    lvl.add(bangboo.level),
    activeSkill.add(bangboo.activeSkill),
    additionalAbility.add(bangboo.additionalAbility),
    ...bangbooReach(bangboo, members).agents.flatMap((member) =>
      withMember(member, reached.add(1))
    ),
  ]
}

export function discTagMapNodeEntries(
  stats: Partial<Record<DiscMainStatKey | DiscSubStatKey, number>>,
  sets: Partial<Record<DiscSetKey, number>>
): TagMapNodeEntries {
  return [
    // Keep catalog order independent of the order in which discs were equipped.
    ...allDiscSetKeys
      .filter((key) => (sets[key] ?? 0) >= 2)
      .map((key) => equipment[key]),

    // Add `sheet:dyn` between the stat and the buff so that we can `detach` them easily
    // Used for disc main/sub stats, as those are fed into the builder at run-time, after nodes are optimized
    dynamicStats,
    ...Object.entries(stats).map(([k, v]) =>
      getStatFromStatKey(discStats, k).add(v)
    ),

    ...Object.entries(sets).map(([k, v]) => discCounts[k].add(v)),
  ]
}

/**
 * @param extraRolls Substat rolls on top of those of the discs. Each is worth as
 * much as on an S-Rank disc, whatever rank the discs have.
 */
export function discsToTagMapNodeEntries(
  discs: IDisc[],
  extraRolls: readonly DiscSubStatKey[] = []
): TagMapNodeEntries {
  const sets: Partial<Record<DiscSetKey, number>> = {},
    stats: Partial<Record<DiscMainStatKey | DiscSubStatKey, number>> = {}
  discs.forEach(({ setKey, mainStatKey, substats, level, rarity }) => {
    sets[setKey] = (sets[setKey] ?? 0) + 1
    stats[mainStatKey] =
      (stats[mainStatKey] ?? 0) + getDiscMainStatVal(rarity, mainStatKey, level)
    substats.forEach(({ key, upgrades }) => {
      if (!key || !upgrades) return
      stats[key] =
        (stats[key] ?? 0) + getDiscSubStatBaseVal(key, rarity) * upgrades
    })
  })
  for (const key of extraRolls)
    stats[key] = (stats[key] ?? 0) + getDiscSubStatBaseVal(key, 'S')
  return discTagMapNodeEntries(stats, sets)
}

const teamCount = ownBuff.common.count.with('et', 'team')

/**
 * What formulas can ask about a squad member outside the roster. They have no key
 * or specialty on their own tags, so effects of Agents in the squad and those that
 * read their stats don't find them: Roxy's longer Windswept or Dialyn's share of
 * their ATK, for example. Their attribute needs no stats, and Remielle's hits take
 * it from the next squad member. Their specialty, faction and attribute still add
 * to `team.common.count`, so Additional Abilities and other squad counts include
 * them without setting `own.common.count`, which per-member Anomaly lookups use to
 * check for stats.
 */
const memberWithoutStats = (member: Member): TagMapNodeEntries => {
  const { attribute, specialty, faction } = getCharacterMeta(member)
  return [
    ...withMember(
      member,
      own.char.key.add(''),
      ownBuff.char.specialty.add(''),
      ownBuff.char.attribute.add(attribute)
    ),
    teamCount.withSpecialty(specialty).add(1),
    teamCount.withFaction(faction).add(1),
    teamCount[attribute].add(1),
  ]
}

const teamEntry = reader.with('et', 'team')
const teamSheets = agg.withAll('et', [])
const positions = ['member0', 'member1', 'member2'] as const
const memberAt = positions.map((et) => reader.with('et', et))
const membersBySource = reader.withAll('src', [], (source, src) => {
  const personal = source.withTag({ et: 'own', dst: null })
  return {
    positions: memberAt.map((entry) => entry.reread(personal)),
    target: reader.withTag({ et: 'target', dst: src }).reread(personal),
    enemy: teamSheets.enemy.reread(
      source.withTag({ et: 'enemyDeBuff', dst: null, name: null })
    ),
    total: teamEntry.add(source.with('et', 'own')),
    // Only pairs that share a squad need these entries. Keep the order of
    // contributions in teamData dependent on the current squad, not this cache.
    to: reader.withAll('dst', [], (destination, dst) => {
      const entry = teamSheets.own.with('src', dst)
      return {
        previous: destination.with('et', 'prevMember').reread(personal),
        next: destination.with('et', 'nextMember').reread(personal),
        team: entry.reread(
          teamSheets.teamBuff.withTag({ dst, src, name: null })
        ),
        others: entry.reread(
          teamSheets.notOwnBuff.withTag({ dst, src, name: null })
        ),
      }
    }),
  }
})

/**
 * @param members The whole squad, in order
 * @param roster The members in the roster, for whom the calculator also gets
 * their stats. The others keep their place in the squad, but no hit scales with
 * them, so they can't have built the Anomaly that it needs.
 */
export function teamData(
  members: readonly Member[],
  roster: readonly Member[] = members
): TagMapNodeEntries {
  return [
    ...members
      .filter((member) => !roster.includes(member))
      .flatMap(memberWithoutStats),
    ...vortexTeamData(members, roster),
    ...anomalyBuilderTeamData(members, roster),
    ...abloomSourceTeamData(members),
    ...ariaAbloomTeamData(members, roster),
    ...ordinaryLuminizeTeamData(members, roster),
    ...seedVanguardTeamData(members),
    ...(roster.includes('Sunna') ? catsGazeTeamData : []),
    // memberx. They are the same for every reader, so the reads don't need the
    // `dst` of a squad member, which gear can't know for its wearer.
    memberAt.map((entry, i) => {
      const src = members[i] ?? members[0]
      return src
        ? membersBySource[src].positions[i]
        : entry.reread(reader.withTag({ et: 'own', dst: null, src }))
    }),
    members.flatMap((dst, i) => [
      membersBySource[members.at(i - 1)!].to[dst].previous,
      membersBySource[members[(i + 1) % members.length]].to[dst].next,
    ]),
    members.map((dst) => membersBySource[dst].target),
    members.flatMap((dst) =>
      members.map((src) => membersBySource[src].to[dst].team)
    ),
    members.flatMap((dst) =>
      members
        .filter((src) => src !== dst)
        .map((src) => membersBySource[src].to[dst].others)
    ),
    members.map((src) => membersBySource[src].enemy),
    ...(nonStackingTeamDataEntries(members) as TagMapNodeEntries),

    // Total Team Stat
    members.map((src) => membersBySource[src].total),
  ].flat()
}

// Enemy stats on `ownBuff.listing` that still debuff the main unit's targets.
const ENEMY_DEBUFF_QS: ReadonlySet<string> = new Set(
  Object.keys(enemyTag.common)
)

/** Match listing reads and sheet fields by sheet + register name. */
export function teamBuffListingKey(tag: Tag): string | null {
  const { sheet, name } = tag
  return sheet && name ? `${sheet}:${name}` : null
}

export function isMindscapeGatedBuff(
  buffName: string | null | undefined,
  mindscape: number
): boolean {
  const match = buffName?.match(/^m(\d)_/)
  return !!match && Number.parseInt(match[1], 10) > mindscape
}

function isEnemyDebuffListingRead(read: Read<Tag>): boolean {
  const q = read.tag.q
  return read.tag.qt === 'common' && !!q && ENEMY_DEBUFF_QS.has(q)
}

function uniqReadsByListingKey(reads: Read<Tag>[]): Read<Tag>[] {
  const seen = new Set<string>()
  return reads.filter((read) => {
    const key = teamBuffListingKey(read.tag)
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/**
 * Team-buff (and whitelisted enemy-debuff) listing reads for one teammate `src`.
 * Used by teammate buff UI discovery on the optimize page.
 */
export function listTeammateTeamBuffReads(
  calc: Calculator | null | undefined,
  teammateKey: CharacterKey,
  mindscape: number
): Read<Tag>[] {
  if (!calc) return []

  const reads = [
    ...calc.listFormulas(teamBuff.listing.buffs),
    ...calc
      .listFormulas(ownBuff.listing.buffs)
      .filter(isEnemyDebuffListingRead),
  ]

  return uniqReadsByListingKey(
    reads.filter(
      (read) =>
        read.tag.src === teammateKey &&
        // Global anomaly team buffs (e.g. Frostbite) use AnomalySection on this page.
        read.tag.sheet !== 'anomaly' &&
        !isMindscapeGatedBuff(read.tag.name, mindscape)
    )
  )
}

/**
 * Conditional keys (`sheet:name`) that gate the given listing reads.
 * @param owner Only the conditionals that this squad member owns
 */
export function conditionalKeysFromReads(
  calc: Calculator,
  reads: Read<Tag>[],
  owner?: CharacterKey
): Set<string> {
  const keys = new Set<string>()
  const collect = conditionVisitor((src, sheet, name) => {
    if (!owner || src === owner) keys.add(`${sheet}:${name}`)
  })
  // Teammate controls use the shared settings of the squad's target.
  for (const read of reads)
    collect(calc.compute(read.with('preset', 'preset0')).meta)
  return keys
}

/**
 * Conditional keys of a teammate that change the main unit's own buffs, as those
 * of the squad member whose ATK Dialyn reads. They need not give the main unit a
 * buff themselves.
 */
export function teammateConditionalKeysReadByMain(
  calc: Calculator,
  teammateKey: CharacterKey,
  mainKey: CharacterKey
): Set<string> {
  const reads = calc
    .withTag({ src: mainKey, dst: mainKey })
    .listFormulas(ownBuff.listing.buffs)
    .filter(({ tag }) => tag.src === mainKey)
  return conditionalKeysFromReads(calc, reads, teammateKey)
}
