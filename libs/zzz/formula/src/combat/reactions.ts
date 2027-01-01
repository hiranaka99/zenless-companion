import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { type DisorderAttribute, enemyAnomalies } from '../data/common/anomaly'
import type { FormulaRef } from '../persistence'
import { damageRef } from './damageRef'
import type { AnomalyStrength, CombatHit, CombatSetting } from './replay'

/** Miyabi's Frost builds up on its own and reacts with Ice. */
export type Gauge = DisorderAttribute
/** Which Anomaly a member's own attribute builds up */
export const gaugeOf = (key: CharacterKey) =>
  key === 'Miyabi' ? 'frost' : getCharacterMeta(key).attribute

/**
 * Like Frost, the attributes of these Agents have their own Anomaly Buildup:
 * Auric Ink, Honed Edge and Genesis Flare. Their Anomaly and the usual one of
 * the same attribute cause Disorder.
 * https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1371.json
 * https://assets.analytics.moe/runs/run_1793828292175
 */
const ownBar: ReadonlySet<CharacterKey> = new Set<CharacterKey>([
  'Yixuan',
  'YeShunguang',
  'Sunbringer',
])
/** What fills up together. An Anomaly only follows its own without Disorder. */
export type Bar = Gauge | CharacterKey
export const barOf = (key: CharacterKey, gauge: Gauge): Bar =>
  ownBar.has(key) && gauge === gaugeOf(key) ? key : gauge

/** Whoever built an Anomaly up the most. All of its damage is theirs */
export type Builder = {
  owner: CharacterKey
  /** On average over the buildup, also that of others */
  strength?: AnomalyStrength
}
/** What damage of an Anomaly keeps from its buildup */
export const fromBuildup = ({
  owner,
  strength,
}: Builder): Pick<CombatHit, 'built'> =>
  strength ? { built: { by: owner, strength } } : {}

/** An Anomaly that the enemy suffers from when an attack hits */
export type Suffered = {
  gauge: Gauge
  by: Builder
  /** How long it has lasted */
  elapsedMs: number
}

/** Damage that an Anomaly deals or lets others deal */
export type Dealt = Pick<
  CombatHit,
  'owner' | 'creditTo' | 'formula' | 'built' | 'settings' | 'elapsedMs'
>
type Deal = (suffered: Suffered) => readonly Dealt[]

/** What an attack does to an enemy that suffers from an Anomaly */
export type Reaction = {
  /**
   * The attacks that cause it. Only heavy ones count, except with `any`, which
   * also stands for what no attack of the squad causes.
   */
  row: readonly string[] | 'chain' | 'any'
  /** Whose attacks, if not only those of the Agent */
  by?: readonly CharacterKey[] | 'squad'
  /**
   * How much of the rows adds up to one reaction, where 1 is one use of a skill.
   * For attacks that go on by themselves, whose last hit nothing marks. It also
   * counts light hits.
   */
  uses?: number
  /** Comes with the first hit of these uses instead of the last */
  atStart?: true
  /** Shortest time between two of them */
  everyMs?: number
  /** Only while the enemy is Stunned, and at most this often in each Stun */
  perStun?: number
  mindscape?: number
  /** Not from this Mindscape Cinema on */
  untilMindscape?: number
} & (
  | {
      deal: Deal
      /** What the Agent gains, on top of the usual */
      decibels?: number
    }
  /** Triggers Assault without any buildup */
  | { assault: true }
  /** Deals the damage of the stored Voidflares */
  | { luminize: string; spends?: true }
  /** Inflicts Sweet Scare for this long */
  | { sweetScareMs: number }
  /** Stacks of Vibrato: Modified */
  | { vibratoModified: number }
  /** Adds time to this Anomaly, up to `capMs` */
  | { extends: Gauge; ms: number; capMs: number }
  /**
   * Makes a Stun longer. Several of these don't add up. With `before`, attacks on
   * an enemy that isn't Stunned count, for the next Stun.
   */
  | {
      stunMs: number
      before?: true | undefined
      /** Only while the enemy is Windswept */
      inWind?: true
    }
  /**
   * Attacks on a Stunned enemy that depend on the time left, or end the Stun.
   * `totalize` is the condition that takes the seconds left.
   */
  | { totalize: string | undefined; endsStun?: true }
)

const gameId = (key: CharacterKey) => Number(getCharacterMeta(key).id)

/** Whoever built the Anomaly up triggers it, with their stats. */
const abloom =
  (source: CharacterKey, row: string, condition: string): Deal =>
  ({ by }) => [
    {
      owner: by.owner,
      ...fromBuildup(by),
      formula: damageRef(source, row),
      settings: [{ actor: source, condition, value: 1 }],
    },
  ]

/** The Agent deals it with the stats of whoever built the Anomaly up. */
const ownAbloom =
  (
    owner: CharacterKey,
    row: string,
    contributor: string,
    settings: readonly CombatSetting[] = []
  ): Deal =>
  ({ by }) => [
    {
      owner,
      ...fromBuildup(by),
      formula: damageRef(owner, row),
      settings: [
        ...settings,
        { actor: owner, condition: contributor, value: gameId(by.owner) },
      ],
    },
  ]

const windAbloom = (kind: 'condensed' | 'sweeping' | 'ultimate'): Deal => {
  const value = ['condensed', 'sweeping', 'ultimate'].indexOf(kind) + 1
  const deal = ownAbloom('Velina', 'windAbloomDmg', 'windContributor', [
    { actor: 'Velina', condition: 'windAbloom', value },
  ])
  return (suffered) => (suffered.gauge === 'wind' ? deal(suffered) : [])
}

/** Which of the settings for the enemy's Anomaly it is */
const enemyAnomaly = (gauge: Gauge, builder: CharacterKey) => {
  const name = builder === 'Sunbringer' ? 'genesisFlare' : gauge
  return (enemyAnomalies as readonly string[]).indexOf(name) + 1
}
/** A part of the Disorder that the enemy's Anomaly would cause */
const enemyDisorder =
  (actor: CharacterKey, row: string): Deal =>
  ({ gauge, by, elapsedMs }) => [
    {
      owner: actor,
      ...fromBuildup(by),
      elapsedMs,
      formula: damageRef(actor, row),
      settings: [
        {
          actor,
          sheet: 'anomaly',
          condition: 'enemyAnomaly',
          value: enemyAnomaly(gauge, by.owner),
        },
        {
          actor,
          sheet: 'anomaly',
          condition: 'enemyAnomalyBuilder',
          value: gameId(by.owner),
        },
      ],
    },
  ]
/** Hers turns the Disorder of whoever built the Anomaly up into a smaller one. */
const yanagiDisorder =
  (value: number): Deal =>
  ({ gauge, by, elapsedMs }) => [
    {
      owner: by.owner,
      ...fromBuildup(by),
      elapsedMs,
      formula: damageRef(by.owner, `disorderDmgInst_${gauge}`),
      settings: [{ actor: 'Yanagi', condition: 'polarityDisorder', value }],
    },
  ]

/** These hit an enemy with Sweet Scare, in the attribute of its Flavor Match. */
export const isSparkles = ({ sheet, name }: FormulaRef) =>
  sheet === 'Yuzuha' && name.startsWith('BasicAttackSugarburstSparkles')

/** These hit in the attribute that their cyclone's Chromatic Tint gives them. */
export const isTintedCyclone = ({ sheet, name }: FormulaRef) =>
  sheet === 'Velina' && name === 'SweepingCyclone_1'

/** How many Voidflares Remielle can store */
export const maxVoidflares = 3
/** One Voidflare. The rows would otherwise deal the damage of a full store. */
export const luminize = (row: string, by: Builder): Dealt => ({
  owner: 'Remielle',
  ...fromBuildup(by),
  formula: damageRef('Remielle', row),
  settings: [
    // The choices count down from a full store.
    { actor: 'Remielle', condition: 'storedVoidflares', value: maxVoidflares },
    {
      actor: 'Remielle',
      condition: 'voidflareContributor1',
      value: gameId(by.owner),
    },
  ],
})

/**
 * One special Voidflare, with Remielle's own stats. She only has them before her
 * first Phase Flow, so the hit doesn't get what that gives.
 */
export const specialLuminize = (row: string): Dealt => ({
  owner: 'Remielle',
  formula: damageRef(
    'Remielle',
    row.replace('_luminize_', '_specialLuminize_')
  ),
  settings: [
    { actor: 'Remielle', condition: 'phaseFlow', value: 0 },
    {
      actor: 'Remielle',
      condition: 'storedSpecialVoidflares',
      value: maxVoidflares,
    },
  ],
})

/** Aria's heavy attacks */
const perfectPitch = ['BasicAttackPerfectPitch_2', 'BasicAttackPerfectPitch_4']

export const maxVibrato = 4
/** Nangong Yu's Abloom when her stacks are cleared */
export const vibrato = (
  stacks: number,
  kind: 'vibrato' | 'vibratoModified' = 'vibrato'
): Deal => {
  const condition = `${kind}Stacks`
  const deal = abloom('NangongYu', `${kind}AbloomDmg`, condition)
  return (suffered) =>
    deal(suffered).map((dealt) => ({
      ...dealt,
      settings: [{ actor: 'NangongYu', condition, value: stacks }],
    }))
}

/**
 * Vortex deals the damage of the Anomaly that it takes away.
 * @param windBy Who built Windswept up
 * @param elapsedMs How long the other Anomaly had lasted. Nothing if Windswept
 * was there first
 */
export const vortex = (
  { gauge, by, elapsedMs }: Suffered,
  windBy: Builder,
  { withVelina, spendsWindbite }: Record<string, boolean>
): Dealt[] => [
  {
    owner: by.owner,
    creditTo: windBy.owner,
    ...fromBuildup(by),
    elapsedMs,
    formula: damageRef(by.owner, `vortexDmgInst_${gauge}`),
    settings: [
      ...(elapsedMs
        ? []
        : [
            {
              actor: by.owner,
              sheet: 'anomaly' as const,
              condition: 'vortexWindsweptFirst',
              value: 1,
            },
          ]),
      ...(withVelina
        ? [
            { condition: 'vortexOwner', value: gameId(windBy.owner) },
            { condition: 'vortexContributor', value: gameId(by.owner) },
            ...(spendsWindbite
              ? [{ condition: 'spendWindbite', value: 1 }]
              : []),
          ].map((s) => ({ ...s, actor: 'Velina' as const }))
        : []),
    ],
  },
]

/**
 * The kit texts say which attack causes which of them. How often each one did in
 * 78 recorded fights is in libs/zzz/docs/enemy-reactions.md.
 */
export const kitReactions: Partial<Record<CharacterKey, readonly Reaction[]>> =
  {
    // Nothing marks the finishing move in steady hits, so count uses.
    Alice: [
      { row: ['BasicAttackStarshineWaltz_2'], uses: 1, assault: true },
      { row: ['UltimateStarfallFinale'], mindscape: 2, assault: true },
    ],
    Aria: [
      {
        row: perfectPitch,
        deal: ownAbloom('Aria', 'perfectPitchAbloomDmg', 'abloomContributor'),
      },
    ],
    Burnice: [
      {
        row: ['EXSpecialAttackIntenseHeatTossingMethod'],
        deal: abloom('Burnice', 'exSpecialAbloomDmg', 'abloom'),
      },
    ],
    Grace: [
      {
        row: ['PulseGrenadeMultiplier'],
        deal: abloom('Grace', 'grenadeAbloomDmg', 'abloom'),
      },
    ],
    // In 30 recorded fights, all but a few of the final hits did.
    Kafka: [
      {
        row: ['BasicAttackTorture_3'],
        deal: enemyDisorder('Kafka', 'basic_lightningSurge_dmg'),
      },
      {
        row: ['EXSpecialAttackNocturneHuntRecitative'],
        deal: enemyDisorder('Kafka', 'exSpecial_lightningSurge_dmg'),
      },
      {
        row: ['BasicAttackDiscordantEcho'],
        deal: enemyDisorder('Kafka', 'basic_polarityDisorder_dmg'),
      },
      // 13s with her Additional Ability, which nearly every squad has
      {
        row: ['BasicAttackDiscordantEcho'],
        extends: 'electric',
        ms: 3000,
        capMs: 13000,
      },
      {
        row: ['UltimateRequiemForYesterday'],
        deal: enemyDisorder('Kafka', 'ult_polarityDisorder_dmg'),
      },
      // When the enemy attacks, at most every 10s. Half of the 214 recorded
      // ones came within 20s of the last.
      {
        row: 'any',
        by: 'squad',
        everyMs: 20000,
        deal: enemyDisorder('Kafka', 'core_lightningSurge_dmg'),
      },
      {
        row: 'chain',
        by: 'squad',
        perStun: 1,
        mindscape: 4,
        deal: enemyDisorder('Kafka', 'm4_lightningSurge_dmg'),
      },
    ],
    // One use of the Finishing Move. His Ultimate keeps the Stun from Mindscape
    // 2 on.
    Hugo: [
      {
        row: ['EXSpecialAttackSoulHunterPunishment'],
        uses: 1,
        totalize: 'stun_left',
        endsStun: true,
      },
      {
        row: ['UltimateBlaspheme'],
        uses: 1,
        untilMindscape: 2,
        totalize: 'stun_left',
        endsStun: true,
      },
      {
        row: ['UltimateBlaspheme'],
        uses: 1,
        mindscape: 2,
        totalize: 'stun_left',
      },
    ],
    Dialyn: [{ row: ['EXSpecialAttackPaper'], stunMs: 2000, before: true }],
    NangongYu: [
      {
        row: ['BasicAttackAdorableExplosiveImpact', 'UltimateMeteorShower'],
        stunMs: 3000,
        before: true,
      },
      // Two stacks of Dance Prowess for each Stun, which Aria can use as well
      {
        row: [
          'EXSpecialAttackTheUnbearableWeightOfLove',
          'BasicAttackAdorableExplosiveImpact',
          'QuickAssistEmergencySave',
          ...perfectPitch,
        ],
        by: ['NangongYu', 'Aria'],
        everyMs: 1000,
        perStun: 2,
        deal: enemyDisorder('NangongYu', 'polarityDisorder_dmg'),
      },
      {
        row: 'chain',
        by: 'squad',
        perStun: 1,
        mindscape: 2,
        deal: enemyDisorder('NangongYu', 'polarityDisorder_dmg'),
      },
      {
        row: [
          'EXSpecialAttackTheUnbearableWeightOfLove',
          'BasicAttackAdorableExplosiveImpact',
        ],
        mindscape: 6,
        vibratoModified: 1,
      },
      { row: ['UltimateMeteorShower'], mindscape: 6, vibratoModified: 2 },
    ],
    // Nearly every hit in the squad, so the next Stun is always longer
    Norma: [{ row: 'any', stunMs: 2000, before: true }],
    Roxy: [{ row: 'any', by: 'squad', stunMs: 2000, before: true }],
    Banyue: [{ row: ['BasicAttackCrushingPeaks'], stunMs: 2000 }],
    Yixuan: [{ row: ['UltimateQingmingSkyshade'], mindscape: 2, stunMs: 3000 }],
    Lighter: ([true, undefined] as const).map((before) => ({
      row: [14, 15].map((i) => `BasicAttackLFormThunderingFist_${i}`),
      stunMs: 3000,
      before,
    })),
    Pyrois: [
      {
        row: ['UltimateUnboundSwordstorm'],
        mindscape: 6,
        stunMs: 3000,
        inWind: true,
      },
      { row: ['UltimateEternalImprisonment'], uses: 0.1, stunMs: 3000 },
      {
        row: ['UltimateEternalImprisonment'],
        uses: 1,
        totalize: undefined,
        endsStun: true,
      },
    ],
    Sunbringer: [
      {
        row: ['UltimateThisWishShallReshapeTheWorld'],
        // None of its hits is heavy.
        uses: 0.1,
        stunMs: 1000,
      },
    ],
    Phoenix: [
      {
        row: ['BasicAttackPurifyingFlame'],
        everyMs: 1000,
        deal: abloom('Phoenix', 'basicAbloomDmg', 'basicAbloom'),
      },
      {
        row: ['SoulSearchingBlaze'],
        everyMs: 1000,
        deal: abloom('Phoenix', 'ultAbloomDmg', 'ultAbloom'),
      },
      {
        row: ['BasicAttackPurifyingFlame', 'SoulSearchingBlaze'],
        everyMs: 1000,
        deal: abloom('Phoenix', 'm4AbloomDmg', 'm4Abloom'),
      },
    ],
    // Recorded actions list Merciless Judgment as steady hits, so count uses.
    Promeia: [
      {
        row: ['EXSpecialAttackExecutionMercilessJudgment'],
        uses: 1,
        deal: abloom(
          'Promeia',
          'mercilessJudgmentAbloomDmg',
          'mercilessJudgmentAbloom'
        ),
        decibels: 100,
      },
      {
        row: ['EXSpecialAttackExecutionMercilessJudgment'],
        uses: 1,
        everyMs: 15000,
        deal: abloom(
          'Promeia',
          'promeiaM6AbloomDmg',
          'mercilessJudgmentAbloom'
        ),
        decibels: 100,
      },
      {
        row: ['ChainAttackHangingJudgment'],
        everyMs: 1000,
        deal: abloom(
          'Promeia',
          'hangingJudgmentAbloomDmg',
          'hangingJudgmentAbloom'
        ),
        decibels: 100,
      },
      {
        row: ['UltimateGlaciatingImpalement'],
        everyMs: 1000,
        deal: abloom(
          'Promeia',
          'glaciatingImpalementAbloomDmg',
          'glaciatingImpalementAbloom'
        ),
        decibels: 100,
      },
    ],
    Remielle: [
      { row: ['AssistFlowerFeatherDance'], uses: 0.1, stunMs: 3000 },
      // She also does this one by herself, off-field.
      {
        row: ['AssistFlowerFeatherDance'],
        uses: 1,
        luminize: 'assist_luminize_dmg',
      },
      { row: ['UltimateDazzlingCurtainCall'], luminize: 'ult_luminize_dmg' },
      {
        row: ['BasicAttackRainbowsEnd'],
        luminize: 'basic_rainbowsEnd_luminize_dmg',
        spends: true,
      },
      {
        row: ['BasicAttackFleetingGrace'],
        luminize: 'basic_fleetingGrace_luminize_dmg',
        spends: true,
      },
    ],
    // 16s and 2s for each of the 12 usual skill levels
    Yuzuha: [
      {
        row: [
          'EXSpecialAttackCavityAlert',
          'EXSpecialAttackCavityAlertRightNow',
          'UltimateSurrenderOrSufferTheMischief',
        ],
        sweetScareMs: 40000,
      },
    ],
    // The cyclones trigger it when they end. A Sweeping Cyclone hits ten times,
    // next to the hits that its Chromatic Tint adds.
    Velina: [
      { row: ['CondensedCyclone'], uses: 1, deal: windAbloom('condensed') },
      { row: ['SweepingCyclone_0'], uses: 10, deal: windAbloom('sweeping') },
      { row: ['UltimateHeedTheTempest'], deal: windAbloom('ultimate') },
    ],
    // The first hit of each Featherbloom
    Vivian: [
      {
        row: ['BasicAttackFeatherbloom'],
        uses: 1,
        atStart: true,
        deal: abloom('Vivian', 'coreAbloomDmg', 'abloom'),
      },
    ],
    Yanagi: [
      { row: ['EXSpecialAttackGekkaRuten_1'], deal: yanagiDisorder(1) },
      { row: ['UltimateRaieiTenge'], everyMs: 1000, deal: yanagiDisorder(2) },
    ],
  }
