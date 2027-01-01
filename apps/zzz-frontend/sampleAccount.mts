import type {
  CharacterKey,
  DiscMainStatKey,
  DiscSlotKey,
  DiscSubStatKey,
} from '@zenless-companion/zzz/consts'
import type { RecommendedDiscs } from '@zenless-companion/zzz/stats/recommended-discs'

// The dm entry point needs Node. Both the CLI and the browser can read the ID map.
// biome-ignore lint/style/noRestrictedImports: only the ID map
import characters from '../../libs/zzz/dm/src/dm/character/characterIdMap.json' with {
  type: 'json',
}

const agents: CharacterKey[] = [
  'Yixuan',
  'Rina',
  'Pulchra',
  'PanYinhu',
  'Nicole',
  'Vivian',
  'Yanagi',
  'Miyabi',
  'Ellen',
  'Lycaon',
  'Lucy',
  'Caesar',
  'Burnice',
  'Jane',
  'Qingyi',
  'ZhuYuan',
  'Seth',
  'Nekomata',
  'Koleda',
  'Grace',
  'Soldier11',
  'Anby',
  'Billy',
  'Anton',
  'Ben',
  'Corin',
  'Piper',
  'Soukaku',
  'Trigger',
  'Phoenix',
]
const sets =
  'YunkuiTales WoodpeckerElectro SwingJazz ThunderMetal FreedomBlues PufferElectro'.split(
    ' '
  )
const engines =
  'QingmingBirdcage HellfireGears SteelCushion DeepSeaVisitor FusionCompiler TheBrimstone TheRestrained TheVault SteamOven StarlightEngine'.split(
    ' '
  )
const mains: Record<number, string[]> = {
  1: ['hp'],
  2: ['atk'],
  3: ['def'],
  4: ['crit_', 'crit_dmg_', 'atk_', 'anomProf'],
  5: ['atk_', 'ether_dmg_', 'electric_dmg_', 'pen_'],
  6: ['atk_', 'impact_', 'enerRegen_', 'anomMas_'],
}
const subs = 'crit_ crit_dmg_ atk_ pen anomProf hp_ def_ atk'.split(' ')
const spareSets = sets.filter((set) => set !== 'YunkuiTales')

// The promo's starting gear and the two drops to try in Disc Review.
// Counts include the initial roll. See the 3.4 main stats and sets in
// libs/zzz/stats/src/recommendedDiscs_gen.json (Yixuan).
const yixuanDiscs: [
  location: 'Yixuan' | '',
  slotKey: DiscSlotKey,
  mainStatKey: DiscMainStatKey,
  rolls: Partial<Record<DiscSubStatKey, number>>,
][] = [
  ['Yixuan', '1', 'hp', { crit_: 1, crit_dmg_: 1, hp_: 1, def_: 5 }],
  ['Yixuan', '2', 'atk', { crit_: 2, crit_dmg_: 3, hp_: 2, def: 1 }],
  ['Yixuan', '3', 'def', { crit_: 1, hp_: 1, anomProf: 3, pen: 3 }],
  ['Yixuan', '4', 'crit_dmg_', { crit_: 2, hp_: 3, pen: 1, def_: 2 }],
  [
    'Yixuan',
    '5',
    'ether_dmg_',
    { crit_: 1, crit_dmg_: 2, hp_: 3, anomProf: 2 },
  ],
  ['Yixuan', '6', 'hp_', { crit_: 2, crit_dmg_: 3, hp: 1, def_: 2 }],
  ['', '1', 'hp', { crit_: 3, crit_dmg_: 3, hp_: 2, def_: 1 }],
  ['', '3', 'def', { crit_: 2, crit_dmg_: 3, hp_: 2, def_: 1 }],
]

// Shared by the interactive demo and the screenshot script. Only the dates
// move with the clock, so a new visit starts with the same gear and plans.
export function sampleAccount(
  materialIds: number[],
  recommended: (agent: CharacterKey) => RecommendedDiscs,
  now = Math.floor(Date.now() / 1000)
) {
  const agentIds = Object.fromEntries(
    Object.entries(characters).map(([id, key]) => [key, Number(id)])
  )
  let state = 7
  const random = (n: number) => {
    state = (state * 48271) % 2147483647
    return state % n
  }
  const pick = <T,>(list: T[]) => list[random(list.length)]
  const entries: Record<string, unknown> = {
    zzz_db_ver: 6,
    zzz_dbIndex: 1,
    zzz_dbMeta: { name: 'Sample', lastEdit: 0, optCharKey: 'Yixuan' },
    zzz_discFarming: { manual: ['Yixuan'] },
  }
  let discs = 0
  let wengines = 0
  const sharedSets = [...recommended('Yixuan').sets, 'BunnyInWonderland']
  const disc = (
    setKey: string,
    slotKey: number,
    location: string,
    level = 15,
    mainStatKey = pick(mains[slotKey])
  ) => {
    const keys = subs.filter((key) => key !== mainStatKey)
    const start = random(keys.length)
    // Four starting lines, then one roll per three levels, as checked by
    // libs/zzz/schema/src/disc.ts (discValidationSchema).
    const substats = [0, 1, 2, 3].map((i) => ({
      key: keys[(start + i) % keys.length],
      upgrades: 1,
    }))
    // Other Agents also need sets that pass Yixuan's filters (including
    // Bunny's equivalent 2p). Keep their spare rolls off her priority stats.
    const upgrades =
      !location && level === 15 && sharedSets.includes(setKey)
        ? substats.filter(
            ({ key }) => !['crit_', 'crit_dmg_', 'hp_'].includes(key)
          )
        : substats
    for (let i = 0; i < Math.floor(level / 3); i++) pick(upgrades).upgrades++
    entries[`zzz_disc_${discs++}`] = {
      setKey,
      rarity: 'S',
      level,
      slotKey: String(slotKey),
      mainStatKey,
      substats,
      location,
      lock: random(4) === 0,
      trash: false,
    }
  }
  agents.forEach((key, i) => {
    const isYixuan = key === 'Yixuan'
    entries[`zzz_character_${key}`] = {
      key,
      level: 60,
      promotion: 5,
      mindscape: isYixuan ? 0 : random(3),
      core: isYixuan ? 6 : 6 - random(3),
      dodge: 4 + random(6),
      basic: 6 + random(6),
      chain: 6 + random(6),
      special: isYixuan ? 12 : 6 + random(6),
      assist: 4 + random(6),
      potential: 0,
    }
    // The three with something missing.
    if (['Rina', 'Pulchra', 'PanYinhu'].includes(key)) {
      if (key === 'Rina')
        for (let slot = 1; slot <= 6; slot++) disc('SwingJazz', slot, key)
      return
    }
    entries[`zzz_wengine_${wengines++}`] = {
      key: isYixuan ? 'QingmingBirdcage' : engines[i % engines.length],
      level: 60,
      modification: 5,
      phase: isYixuan ? 1 : 1 + random(3),
      location: key,
      lock: true,
    }
    if (isYixuan) {
      for (const [location, slotKey, mainStatKey, rolls] of yixuanDiscs) {
        entries[`zzz_disc_${discs++}`] = {
          setKey:
            slotKey === '5' || slotKey === '6'
              ? 'WoodpeckerElectro'
              : 'YunkuiTales',
          rarity: 'S',
          level: 15,
          slotKey,
          mainStatKey,
          substats: Object.entries(rolls).map(([key, upgrades]) => ({
            key,
            upgrades,
          })),
          location,
          lock: false,
          trash: false,
        }
      }
      return
    }
    const [four, two] = [sets[i % 6], sets[(i + 1) % 6]]
    for (let slot = 1; slot <= 6; slot++) disc(slot < 5 ? four : two, slot, key)
  })
  for (let i = 0; i < 120; i++)
    disc(pick(spareSets), 1 + random(6), '', pick([0, 3, 9, 15, 15, 15]))

  // Give each default search a matching build without borrowing equipped
  // gear. Use the same game recommendations as defaultOptConfig.
  for (const agent of agents) {
    if (agent === 'Yixuan') continue
    const {
      sets: [four, two],
      slot4,
      slot5,
      slot6,
    } = recommended(agent)
    for (let slot = 1; slot <= 3; slot++) disc(four, slot, '')
    disc(four, 4, '', 15, slot4[0])
    disc(two, 5, '', 15, slot5[0])
    disc(two, 6, '', 15, slot6[0])
  }

  const squads = [
    ['Ether', ['Yixuan', 'Lucy', 'Nicole'], 'Snap'],
    ['Disorder', ['Miyabi', 'Yanagi', 'Soukaku'], 'PomPom'],
    ['', ['Jane', 'Seth'], undefined],
  ]
  squads.forEach(([name, agents, bangboo], order) => {
    entries[`zzz_namedSquad_${order}`] = {
      name,
      agents,
      ...(bangboo && { bangboo }),
      order,
      rooms: [],
    }
  })

  const skills = (level: number) => ({
    basic: level,
    dodge: level,
    assist: level,
    special: level,
    chain: level,
  })
  entries.zzz_plans = {
    plans: [
      { agent: 'Yixuan', level: 60, promotion: 5, core: 6, ...skills(12) },
      { agent: 'Soldier11', level: 60, promotion: 5, core: 6, ...skills(11) },
    ],
    unknown: [],
  }

  const day = 86400
  const channel = (
    type: number,
    id: number,
    featured: number[],
    pullsUntilS: number,
    pullsUntilA: number
  ) => ({
    id,
    type,
    scheduleId: id,
    ...(type !== 1 && { startsAt: now - 15 * day, endsAt: now + 6 * day }),
    cost: [{ itemId: type === 1 ? 110 : type === 5 ? 112 : 111, count: 1 }],
    featuredS: featured,
    featuredA: [],
    pullsUntilS,
    pullsUntilA,
  })
  entries.zzz_accountData = {
    gameVersion: '3.4',
    updatedAt: now - 1200,
    interKnotLevel: 60,
    items: [
      { id: 10, count: 2_431_880 },
      { id: 100, count: 3_520 },
      { id: 110, count: 14 },
      { id: 111, count: 9 },
      { id: 112, count: 21 },
      { id: 501, count: 168, recoveredAt: now - 90 },
      ...materialIds.map((id) => ({
        id,
        count: random(id % 100 > 29 ? 12 : 60),
      })),
    ],
    channels: [
      channel(1, 1001, [], 52, 6),
      channel(2, 2001, [agentIds.Phoenix].filter(Boolean), 47, 3),
      channel(3, 3001, [], 61, 8),
      channel(5, 5001, [], 33, 2),
    ],
    agents: agents
      .filter((key) => agentIds[key])
      .map((key, i) => ({
        id: agentIds[key],
        obtainedAt: now - (400 - i * 12) * day,
      })),
  }
  // Fictional pull history, with IDs in chronological order.
  const pulls = []
  for (const [channelType, total] of [
    [1, 210],
    [2, 340],
    [3, 120],
    [5, 90],
  ]) {
    let sinceS = 0
    for (let i = 0; i < total; i++) {
      sinceS++
      const s = sinceS >= 58 + random(30)
      if (s) sinceS = 0
      const rank = s ? 4 : i % 10 === 9 ? 3 : 2
      pulls.push({
        channelType,
        rank,
        itemId:
          s && channelType < 3
            ? agentIds[pick(agents)]
            : channelType === 5
              ? pick([[53017], [54015, 54010, 54024, 54025]][+s])
              : 12000 + rank,
        time: now - (total - i) * 21_600 - channelType * 60,
      })
    }
  }
  pulls.sort((a, b) => a.time - b.time)
  entries.zzz_pullHistory = {
    channels: [1, 2, 3, 5].map((type) => ({ type, readAt: now - 1200 })),
    pulls: pulls.map((p, i) =>
      [1_700_000_000_000 + i, p.channelType, p.itemId, p.rank, p.time].join()
    ),
  }
  return entries
}
