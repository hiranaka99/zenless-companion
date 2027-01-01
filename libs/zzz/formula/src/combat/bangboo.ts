import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import type { Gauge } from './reactions'

type BangbooHit = {
  attribute: Gauge
  /** Both as in game, at Skill Lv. 10 */
  buildup: number
  daze: number
}
export type BangbooAttack = {
  /** In the game's files */
  id: string
  /** When it first uses its Active Skill, and how often from then on */
  firstMs: number
  everyMs: number
  /** One use can hit several times. Without this, it does so once and at once */
  afterMs?: readonly number[]
  /**
   * When each quarter of a hit's buildup comes, for an attack that goes on for
   * seconds. Medians of the recorded ones
   */
  partsMs?: readonly number[]
  /**
   * What each of these does, in this squad, with this active member, and to an
   * enemy with this Attribute Anomaly
   */
  hits: (
    squad: readonly CharacterKey[],
    active: CharacterKey,
    anomaly?: Gauge
  ) => readonly BangbooHit[]
}

const always =
  (attribute: BangbooHit['attribute'], buildup: number, daze: number) => () => [
    { attribute, buildup, daze },
  ]
const isPhysical = (key: CharacterKey) =>
  getCharacterMeta(key).attribute === 'physical'
const isSection6 = (key: CharacterKey) =>
  getCharacterMeta(key).faction === 'HollowSpecialOoperationsSection6'

/**
 * What the Bangboo's Active Skill does to the enemy. Their own damage is about
 * 1% of a squad's and isn't simulated.
 *
 * `ElementAccumulationValue` times the Anomaly Mastery, and the Daze Multiplier
 * at Skill Lv. 10 times the Impact, give the buildup and Daze of every one in the
 * recorded fights, except where a comment says so. The times are the medians of
 * those fights. They are longer than the cooldown, because a Bangboo doesn't
 * attack at once.
 * https://github.com/genshin-optimizer/zzz-hakushin-data/tree/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/bangboo
 */
export const bangbooAttacks = {
  AgentGulliver: {
    // 120% more buildup on an enemy with another Attribute Anomaly
    id: '54014',
    firstMs: 13400,
    everyMs: 24000,
    hits: (squad, _, anomaly) =>
      always(
        'electric',
        anomaly &&
          anomaly !== 'electric' &&
          squad.filter(isSection6).length >= 2
          ? 812
          : 369,
        458
      )(),
  },
  Ariel: {
    id: '54023',
    firstMs: 11000,
    everyMs: 31100,
    partsMs: [750, 1500, 1600, 1650],
    hits: always('ether', 462, 642),
  },
  Bangvolver: {
    // Four of eight shots were enhanced ones.
    id: '54013',
    firstMs: 11700,
    everyMs: 21000,
    hits: always('physical', 498, 618),
  },
  Belion: {
    id: '54017',
    firstMs: 12000,
    everyMs: 27800,
    hits: always('physical', 495, 687),
  },
  Birkblick: {
    id: '54020',
    firstMs: 22300,
    everyMs: 32800,
    afterMs: [0, 3400, 7600],
    hits: always('physical', 136, 255),
  },
  Devilboo: {
    id: '54003',
    firstMs: 12300,
    everyMs: 31500,
    afterMs: [0, 8000, 16000],
    hits: always('ether', 162, 200),
  },
  Luckyboo: {
    // 40% more buildup, and more hits because the skill lasts longer
    id: '53002',
    firstMs: 16700,
    everyMs: 26700,
    partsMs: [650, 2100, 3500, 5400],
    hits: (squad) =>
      squad.filter(isPhysical).length >= 2
        ? always('physical', 575, 510)()
        : always('physical', 370, 459)(),
  },
  Mercury: {
    id: '54019',
    firstMs: 17400,
    everyMs: 28600,
    partsMs: [200, 700, 1300, 2250],
    hits: always('fire', 413, 573),
  },
  Penguinboo: {
    id: '53001',
    firstMs: 22300,
    everyMs: 22900,
    partsMs: [450, 1500, 2700, 3900],
    hits: always('ice', 415, 462),
  },
  Plugboo: {
    id: '54008',
    firstMs: 13100,
    everyMs: 19600,
    hits: always('electric', 317, 352),
  },
  PomPom: {
    // 80% more buildup for Kafka or the Agent Robin, as in all recorded fights
    id: '54025',
    firstMs: 14100,
    everyMs: 30200,
    hits: (squad) =>
      always(
        'physical',
        squad.includes('Kafka') || squad.includes('Robin') ? 648 : 360,
        502
      )(),
  },
  RedMoccus: {
    id: '54011',
    firstMs: 15000,
    everyMs: 34000,
    hits: always('physical', 495, 687),
  },
  Robin: {
    id: '54016',
    firstMs: 12900,
    everyMs: 29000,
    partsMs: [900, 4100, 5200, 5500],
    // With a Mockingbird member, the Specialty of the active one picks the card.
    // Otherwise, each of the three comes as often.
    hits: (squad, active) => {
      const cards = {
        attack: always('physical', 365, 474),
        stun: always('physical', 319, 1102),
        // 14 to 22 cards with 84 each. The mean of 189 uses in 46 fights.
        anomaly: always('ether', 1510, 474),
      }
      const { specialty } = getCharacterMeta(active)
      const isMockingbird = (key: CharacterKey) =>
        getCharacterMeta(key).faction === 'Mockingbird'
      if (specialty in cards && squad.some(isMockingbird))
        return cards[specialty as keyof typeof cards]()
      return [...always('physical', 228, 396)(), ...always('ether', 161, 158)()]
    },
  },
  Sharkboo: {
    id: '54001',
    firstMs: 16500,
    everyMs: 18700,
    partsMs: [150, 1200, 1200, 1200],
    hits: always('ice', 238, 263),
  },
  Sleepwalkerboo: {
    id: '54024',
    firstMs: 14500,
    everyMs: 34000,
    hits: always('physical', 413, 573),
  },
  Sprout: {
    id: '54021',
    firstMs: 20900,
    everyMs: 31700,
    hits: always('physical', 462, 642),
  },
  UltraJake: {
    id: '54022',
    firstMs: 14400,
    everyMs: 37100,
    afterMs: [0, 8300, 16600],
    hits: always('fire', 165, 229),
  },
} as const satisfies Record<string, BangbooAttack>

/** A Bangboo whose attacks can be simulated */
export type AttackingBangboo = keyof typeof bangbooAttacks
export const attackingBangboos = Object.keys(
  bangbooAttacks
) as AttackingBangboo[]

const timeOf = (
  { firstMs, everyMs, afterMs = [0], partsMs = [0] }: BangbooAttack,
  count: number
) => {
  const hit = Math.floor(count / partsMs.length)
  return (
    firstMs +
    Math.floor(hit / afterMs.length) * everyMs +
    afterMs[hit % afterMs.length] +
    partsMs[count % partsMs.length]
  )
}

/** When the Bangboo hits in a fight of this length */
export function bangbooTimes(key: AttackingBangboo, durationMs: number) {
  const times: number[] = []
  for (;;) {
    const atMs = timeOf(bangbooAttacks[key], times.length)
    if (atMs >= durationMs) return times
    times.push(atMs)
  }
}

/** Gives the hits since the last call, up to a time that never goes back. */
export function bangbooHits(
  key: AttackingBangboo,
  squad: readonly CharacterKey[]
) {
  const bangboo: BangbooAttack = bangbooAttacks[key]
  const { hits, partsMs: { length: parts } = [0] } = bangboo
  let count = 0
  const next = () => timeOf(bangboo, count)
  return (atMs: number, active: CharacterKey, anomaly?: Gauge) => {
    const due: BangbooHit[] = []
    for (; next() <= atMs; count++)
      for (const { buildup, daze, attribute } of hits(squad, active, anomaly))
        due.push({ attribute, buildup: buildup / parts, daze: daze / parts })
    return due
  }
}
