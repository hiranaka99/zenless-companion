import type { AttributeKey, CharacterKey } from '@zenless-companion/zzz/consts'
import { contaminatedAttributes } from '../data/common/anomaly'
import type { DamageType } from '../data/util'
import {
  anySpecial,
  cast,
  chainUlt,
  type EffectRule,
  type EffectTime,
  type EffectTrigger,
  ex,
  exChain,
  exChainUlt,
  exUlt,
  type FollowUp,
  type KitState,
  type Points,
  type Rules,
  type TriggeredRule,
} from './effectRules'

/** Starts with damage of the owner's rows. `Skill` stands for all of its hits */
const rows = (names: readonly string[], ms: EffectTime): TriggeredRule => ({
  on: [{ row: names }],
  ms,
})
/** Starts with damage of these types */
const hits = (
  hit: Extract<EffectTrigger, { hit: unknown }>['hit'],
  ms: EffectTime
): TriggeredRule => ({ on: [{ hit }], ms })

const tintedCyclone = (contaminated: AttributeKey): TriggeredRule => ({
  on: [{ row: ['SweepingCyclone'], contaminated }],
  ms: 35000,
})

/** Long enough to last until the next hit of a series */
const KEEP = 2000

const bindingSeal: EffectRule = {
  on: [
    {
      row: [
        'BasicAttackRazorWire_4',
        'SpecialAttackLockedPosition',
        'DodgeCounterStranglingReversal',
      ],
    },
    // Not every damage of this kind, because that of Mindscape 6 is one too.
    { row: ['ChainAttackLunaluxSnare'] },
    { hit: ['ult', 'quickAssist', 'assistFollowUp'] },
  ],
  ms: 'fight',
  end: {
    on: [
      {
        row: [
          'SpecialAttackBindingSunderFirstForm',
          'EXSpecialAttackBindingSunderFinalForm',
        ],
      },
    ],
    lingerMs: 10000,
  },
}
/**
 * The other stance ends one, but its bonus stays for a while. Yanagi's Special
 * Attacks switch, so both are on after them.
 */
const stance = (own: string, other: string): EffectRule => ({
  on: [{ row: [own] }, { cast: anySpecial, ms: 8000 }],
  ms: 'fight',
  end: { on: [{ row: [other] }], lingerMs: 8000 },
})
const unbridledSpear: readonly EffectTrigger[] = [
  {
    row: [
      'BasicAttackFrostTippedSpear_3',
      'EXSpecialAttackScatteredJade',
      'EXSpecialAttackShatteredJade',
    ],
  },
  { hit: ['assistFollowUp', 'chain', 'ult', 'dodgeCounter'] },
]
/**
 * Parts of EX Special Attacks that didn't trigger Featherbloom in the recorded
 * fights, because their first part already had
 */
const secondParts = [
  'EXSpecialAttackExecutionGlacialDeath',
  'EXSpecialAttackGekkaRuten_1',
  'EXSpecialAttackIntenseHeatStirringMethod_1',
  'EXSpecialAttackIntenseHeatStirringMethodDoubleShot_1',
  'EXSpecialAttackReallyHeavy',
  'VortexClusterGrenadeBaseMultiplier',
]
const vivianAttacks = [
  'BasicAttackFlutteringFrockSuspension',
  'EXSpecialAttackFlutteringFrockPlunge',
  'BasicAttackFeatherbloom',
]

/**
 * The texts give the numbers, and the game data the frames. They're counted from
 * the first hit here, which recorded fights have the usual times of. Flight
 * Feathers are the reserve. It holds five, and three more as Overflow.
 * https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/JsonBytes/NewAbility/AvatarAbility/VivianAbility/Vivian_BranchManager.json
 */
const guardFeathers: Points = {
  initial: 0,
  atStart: { mindscape: 4, initial: 5 },
  max: 5,
  gains: [],
  empties: [
    {
      on: {
        row: [
          'BasicAttackFlutteringFrockSuspension',
          'EXSpecialAttackFlutteringFrockPlunge',
        ],
        mindscape: 6,
      },
    },
  ],
  reserve: {
    initial: 2,
    max: 8,
    gains: [
      { on: { row: ['BasicAttackNoblewomanWaltz'] }, points: 1 },
      {
        on: { row: ['EXSpecialAttackVioletRequiem'] },
        points: 3,
        afterMs: 400,
      },
      {
        on: { row: ['EXSpecialAttackVioletRequiem'], mindscape: 6 },
        points: 1,
        afterMs: 400,
      },
      { on: { row: ['EXSpecialAttackFlutteringFrockPlunge'] }, points: 1 },
      { on: { row: ['EXSpecialAttackNoblewomanTwirl'] }, points: 1 },
      {
        on: { row: ['ChainAttackChorusOfCelestialWings'] },
        points: 2,
        afterMs: 650,
      },
      {
        on: { row: ['UltimateSoaringBirdsSong'] },
        points: 5,
        afterMs: 1100,
      },
      {
        on: { row: ['AssistFollowUpFeatherbladeExecution'] },
        points: 2,
        afterMs: 400,
      },
      {
        on: { cast: ['defensiveAssist', 'evasiveAssist'], by: 'others' },
        points: 1,
        everyMs: 10000,
      },
    ],
    turns: [
      // They turn with its first heavy hit, 1.40s into it. That goes for 1,121
      // times in 77 recorded fights.
      {
        on: { row: ['BasicAttackFlutteringFrockSuspension'], heavy: true },
      },
      {
        on: { row: ['EXSpecialAttackFlutteringFrockPlunge'] },
        afterMs: 240,
      },
      {
        on: { cast: ex, by: 'others', during: 'any' },
        points: 1,
        everyMs: 1500,
      },
    ],
    refund: { mindscape: 1, per: 4 },
  },
}

/** Whenever one of the skills costs HP, for as long as effects ask for */
const hpLoss = (names: readonly string[]) => ({
  on: [{ row: names }],
  ms: 0,
})
const harmonicShield = [
  'SpecialAttackAllVoicesSingWithMe',
  'SpecialAttackSongsInHarmony',
  'EXSpecialAttackSeismicChorus',
  'EntrySkillMomentOfStarglow',
]
const delusionReprise = cast(['ult'], 30000)
const coldBlooded = cast(['ult'], 30000)
// Any of these activates it with 100 Frostbite Points. The Entry Skill is only
// possible with them.
const zhaoWellspring: TriggeredRule = {
  on: [
    { cast: exChainUlt },
    {
      row: [
        'EntrySkillBurstOfFrost',
        'AssistFollowUpFrostlightReflection',
        'BasicAttackFinalVerdict',
      ],
    },
  ],
  ms: 40000,
  gauge: {
    full: 100,
    gains: [
      { on: { row: ['EntrySkillBurstOfFrost'] }, points: 100 },
      { on: { cast: exUlt }, points: 20 },
      { on: { cast: ['chain'] }, points: 5 },
      { on: { hit: 'any', by: 'squad' }, points: 6, everyMs: 3000 },
    ],
  },
}
/** The other skills and attacks that Dream upgrades to a Harmony */
const luciaUpgrades = [
  'BasicAttackOrbitalCombo_5',
  'DodgeCounterStardustEcho_1',
  'SpecialAttackSymphonyOfTheReaperStorm_1',
  'QuickAssistCrushingMist_1',
]
const frostbiteEmbrace = [
  'BasicAttackFrostbiteEmbrace',
  'BasicAttackCrushingStrike',
]

/** Attacks of Remielle that apply Lumiflux Buildup, or make her attack by herself */
const lumifluxBuildup: readonly EffectTrigger[] = [
  { cast: anySpecial },
  { row: ['BasicAttackFleetingGrace'] },
  { leave: true },
]

/** What gear and other effects react to. See `KitState` */
export const kitStates: Partial<
  Record<CharacterKey, Partial<Record<KitState, TriggeredRule>>>
> = {
  Aria: { etherVeil: delusionReprise },
  Cissia: { etherVeil: coldBlooded },
  Evelyn: {
    // The Shield nearly always stayed until the next one in recorded fights.
    shield: { on: [{ cast: chainUlt, mindscape: 4 }], ms: 'fight' },
  },
  // Assumes that she starts and stays in the Dream state.
  Lucia: {
    etherVeil: {
      on: [
        { opening: true },
        { cast: ex, ms: 16000 },
        { cast: ['ult'], ms: 32000 },
      ],
      ms: 40000,
      extend: { capMs: 300000 },
    },
  },
  Manato: {
    hpLoss: hpLoss([
      'BasicAttackBlazingWindMistySlash',
      'SpecialAttackReturnToAshes',
      'AssistFollowUpLoneShadowBreakingFang',
    ]),
  },
  NangongYu: { etherVeil: delusionReprise },
  Nekomata: {
    backAttacks: rows(['DodgeCounterFluffyPiercingClaw'], 40000),
  },
  // "When any squad member Stuns an enemy, or when Norma consumes Preheated
  // Chamber to trigger a Chain Attack". A Hat Trick does that when it hits.
  Norma: {
    topHat: { ...rows(['BasicAttackHatTrick'], 1500), everyMs: 5000 },
    missileBay: {
      on: [
        { stun: true, mindscape: 1, ms: 12000 },
        {
          cast: ['chain'],
          by: 'others',
          with: 'topHat',
          mindscape: 1,
          ms: 12000,
        },
        { stun: true },
        { cast: ['chain'], by: 'others', with: 'topHat' },
      ],
      ms: 8000,
    },
  },
  // Lumiflux Buildup isn't simulated, so every Attribute Anomaly counts as
  // Refringed. In recorded fights, the first one starts these effects.
  Remielle: { refringe: { on: [{ anomaly: 'any', by: 'squad' }], ms: 0 } },
  Robin: { shield: rows(harmonicShield, 20000) },
  StarlightBilly: { hpLoss: hpLoss(['SpecialAttackDriveSuppression']) },
  Sunna: {
    etherVeil: rows(['EXSpecialAttackSpecialPhotographyTechnique'], 40000),
  },
  YeShunguang: {
    etherVeil: {
      on: [
        { row: ['UltimateChasingStorms', 'EntrySkillIlluminatingDarkness'] },
      ],
      ms: 16000,
      onField: true,
      end: {
        on: [
          {
            row: [
              'EXSpecialAttackEnlightenedMindReturnToDust',
              'UltimateCleavingHeavens',
            ],
          },
        ],
      },
    },
  },
  Yidhari: {
    // It costs 3,000 Decibels, which nothing here tracks. In five recorded
    // fights, she had them again after 33s to 49s.
    etherVeil: {
      on: [{ row: frostbiteEmbrace }],
      ms: 30000,
      extend: { capMs: 300000 },
      everyMs: 40000,
    },
    hpLoss: hpLoss(frostbiteEmbrace),
    // She heals a third of the missing HP at most, and stayed below 50% for 90%
    // to 95% of her damage in five recorded fights.
    lowHp: rows(frostbiteEmbrace, 'fight'),
  },
  Zhao: { etherVeil: zhaoWellspring },
}

/** Hits that remove Contamination, so another attribute can set it again */
export const cleansing: Partial<Record<CharacterKey, readonly string[]>> = {
  Roxy: ['SpecialAttackForgiveMeForNotSeeingYouOff'],
}

/**
 * Rows that a summon deals instead of the Agent. While both had hit the enemy,
 * Kaboom the Cannon had a stack for each of them in most of the recorded fights'
 * hits: Lucy's 838 of 838, Yuzuha's 3,455 of 3,636 and Sunna's 277 of 343. With Ju
 * Fufu's Hu Wei it was only 308 of 1,155, so it isn't listed.
 */
export const summonRows: Partial<Record<CharacterKey, readonly string[]>> = {
  Lucy: ['GuardBoarsSpinningSwing', 'GuardBoarsToArms'],
  Sunna: ['BasicAttackNaughtyCatSpotted', 'EXSpecialAttackBubblegumBarrage'],
  Yuzuha: ['BasicAttackTanukiHelper'],
}

/**
 * Rows that come with a use of another skill. A Tremolo counts as an EX Special
 * Attack, but the Tone Clusters after it are what hits distant enemies.
 */
export const countsAs: Partial<
  Record<CharacterKey, Readonly<Record<string, DamageType>>>
> = { AstraYao: { Chord_1: 'exSpecial' } }

/** Enemies and positions can cause these too, so only some kits decide them. */
const alsoByChance: ReadonlySet<unknown> = new Set<KitState>([
  'hpLoss',
  'lowHp',
  'shield',
  'backAttacks',
])

/** The rule if it can tell when the condition applies to this member */
export function ruleFor(
  key: CharacterKey,
  rule: EffectRule | undefined
): EffectRule | undefined {
  if (!rule) return undefined
  const states =
    'while' in rule
      ? [rule.while]
      : rule.on.map((trigger) => 'starts' in trigger && trigger.starts)
  return states.some(
    (state) => alsoByChance.has(state) && !kitStates[key]?.[state as KitState]
  )
    ? undefined
    : rule
}

/**
 * When the conditions of Agent kits apply, from the text of the kits.
 * effectRules.test.ts checks the times against it. A setting without a rule
 * keeps what the player saved. That is right for settings that
 * - change one attack, or count what it used up
 * - depend on distance, luck or enemy attacks
 * - depend on a gauge that the rotation doesn't track
 */
export const kitRules: Partial<Record<CharacterKey, Rules>> = {
  Alice: {
    assault_triggered: { on: [{ anomaly: 'physical' }], ms: 30000 },
  },
  Anby: { m1After4thBasicHit: rows(['BasicAttackTurboVolt_3'], 30000) },
  Anton: { chain_ult_used: cast(chainUlt, 12000) },
  Aria: {
    etherVeil: delusionReprise,
    // 707 of 713 hits of these in four recorded fights had both stacks.
    fandomPower: {
      on: [
        {
          row: [
            'BasicAttackPerfectPitch_2',
            'BasicAttackPerfectPitch_3',
            'BasicAttackPerfectPitch_4',
          ],
          stacks: 2,
          needsIt: true,
        },
      ],
      ms: 100,
      max: 2,
    },
    momentOfDelusion: {
      on: [{ cast: ['ult'], mindscape: 6, ms: 'fight' }, { cast: ['ult'] }],
      ms: 15000,
    },
  },
  AstraYao: {
    attack_hits: { on: [{ hit: 'any' }], ms: 30000, max: 3 },
    // Quick Assists and the like also count, while she sings.
    graceful_andante: {
      on: [
        {
          row: [
            'BasicAttackInterlude',
            'BasicAttackChorus',
            'BasicAttackFinale',
            // The Tremolo that answers a teammate who switches in
            'Chord_0',
          ],
        },
        {
          cast: ['quickAssist', 'chain', 'defensiveAssist', 'evasiveAssist'],
          by: 'others',
          with: 'idyllic_cadenza',
        },
      ],
      ms: 20000,
      extend: { capMs: 30000 },
    },
    idyllic_cadenza: {
      on: [
        {
          row: [
            'SpecialAttackWindchimesOaths',
            'ChainAttackTipsyConcerto',
            'UltimateFantasianSonata',
            // These need the state, so it's on if they hit.
            'BasicAttackInterlude',
            'BasicAttackChorus',
            'Chord',
          ],
        },
      ],
      ms: 'fight',
      end: { on: [{ row: ['BasicAttackFinale'] }] },
    },
  },
  Banyue: {
    exSpecialFollowUpUsed: cast(['exSpecial', 'assistFollowUp'], 30000),
    tremor: rows(
      ['EXSpecialAttackOnesPath', 'EXSpecialAttackEarthShaker'],
      30000
    ),
    // Those that need Mountain's Might. From Mindscape 6 on, all of them count.
    vidyaraja: {
      on: [
        { cast: ex, mindscape: 6, ms: 30000 },
        {
          row: [
            'EXSpecialAttackLionsRoarWrath',
            'EXSpecialAttackMountainTremorWrath',
          ],
        },
      ],
      ms: 8000,
      max: 3,
      oncePerAction: true,
    },
  },
  Ben: { attackLaunched: rows(['EXSpecialAttackCashflowCounter'], 12000) },
  Billy: {
    m6_stacks: { on: [{ hit: 'any', stacks: 0.1 }], ms: 'fight', max: 5 },
    ult_dmg_stacks: {
      on: [{ cast: ['chain'] }],
      ms: 'fight',
      max: 2,
      end: { on: [{ hit: ['ult'] }], lingerMs: 5000 },
    },
  },
  Burnice: {
    // While she sprays, until its next hit
    exSpecial_active: {
      on: [
        {
          row: ['EXSpecialAttackIntenseHeatStirringMethodDoubleShot'],
          mindscape: 6,
        },
      ],
      ms: 200,
    },
    thermal_penetration: {
      on: [{ row: ['core_afterburn_dmg', 'm6_additional_afterburn_dmg'] }],
      ms: 6000,
      max: 5,
    },
  },
  Caesar: {
    // Perfect Blocks and Retaliation also count, but depend on the enemy.
    ability_debuff: {
      on: [{ cast: ['defensiveAssist'] }, { row: ['BasicAttackDeadEnd'] }],
      ms: 30000,
    },
    exSpecial_assistFollowup_used: rows(
      ['EXSpecialAttackOverpoweredShieldBash', 'AssistFollowUpAidingBlade'],
      15000
    ),
  },
  Cissia: {
    corrodeBone: { on: [{ row: ['CorrodeBone'] }], ms: 15000, max: 3 },
    etherVeil: coldBlooded,
    // Every Venom lasts 5s, and the effect another 30s. These are the Venom that
    // a skill gives at least. Serpent's Kiss uses up all of it.
    venom: {
      on: [
        { opening: true, mindscape: 1, ms: 60000 },
        { opening: true },
        { cast: exChainUlt },
        { row: ['BasicAttackTongueFlick_3'], ms: 40000 },
      ],
      ms: 45000,
      end: { on: [{ row: ['BasicAttackSerpentsKiss'] }], lingerMs: 30000 },
    },
  },
  Claret: {
    // Some of her skills need this state and don't let it end, so it's still on
    // after they hit.
    crimsonInscription: {
      on: [
        {
          row: [
            'BasicAttackBloodbloomOathStarforging',
            'BasicAttackBloodbloomOathSubduingAxe',
            'SpecialAttackBloodbloomOathCleavingGoldAndIron',
            'SpecialAttackBloodbloomOathBloodBurialAssault',
          ],
          ms: KEEP,
        },
        {
          row: ['EXSpecialAttackBloodbloomOathSecretForgingTechniques'],
          mindscape: 2,
          ms: 18000,
        },
        { row: ['EXSpecialAttackBloodbloomOathSecretForgingTechniques'] },
        // These have the same bonuses without the state.
        { hit: ['chain', 'ult', 'assistFollowUp'], ms: KEEP },
      ],
      ms: 16000,
      prolong: { on: { cast: ['chain'] }, ms: 2000 },
    },
    // Needs Gash on the enemy. Other members can trigger Maim too.
    remnantEdge: rows(
      [
        'SpecialAttackBloodbloomOathCleavingGoldAndIron',
        'SpecialAttackBloodbloomOathBloodBurialAssault',
      ],
      40000
    ),
  },
  Corin: {
    chain_ult_hit: hits(chainUlt, 15000),
    // Detonations that share a row with slashes don't use it up here.
    charge: {
      on: [
        {
          row: [
            'BasicAttackWipeout_2',
            'BasicAttackWipeout_4',
            'ChainAttackSorry',
            'DashAttackOopsyDaisy',
            'EXSpecialAttackSkirtAlert_1',
            'SpecialAttackCleanSweep_1',
            'UltimateVeryVerySorry',
          ],
        },
      ],
      ms: 'fight',
      max: 40,
      end: {
        on: [
          { row: ['EXSpecialAttackSkirtAlert_2', 'SpecialAttackCleanSweep_2'] },
        ],
        lingerMs: 1,
      },
    },
    exSpecial_chain_ult_hits: {
      on: [{ hit: exChainUlt }],
      ms: 5000,
      max: 20,
    },
  },
  Dialyn: {
    overwhelmingly_positive: {
      on: [{ cast: exUlt }],
      ms: 15000,
      extend: { ms: 10000, belowMs: 35000 },
    },
    malicious_complaint: rows(['EXSpecialAttackPaper'], 'stun'),
  },
  Ellen: {
    flash_freeze_consumed: {
      on: [{ row: ['BasicAttackFlashFreezeTrimming'] }],
      ms: 15000,
      max: 6,
      timers: 'separate',
      oncePerAction: true,
    },
    // A Quick Assist gives her Quick Charge.
    exSpecial_chain_quickCharge: cast([...exChain, 'quickAssist'], 6000),
    ice_attacks: {
      on: [{ hit: 'any', attribute: 'ice' }],
      ms: 10000,
      max: 10,
    },
  },
  Evelyn: {
    binding_seal: bindingSeal,
    enemy_bound: bindingSeal,
    m4_shield_exists: { while: 'shield' },
  },
  Grace: {
    // For the next Shock, until that ends 10s after it starts. In a recorded
    // fight, uses during a Shock did not count for the next one.
    exSpecialHit: {
      on: [{ hit: ['exSpecial'], outside: 'electric' }],
      ms: 'fight',
      max: 2,
      oncePerAction: true,
      end: { on: [{ anomaly: 'electric', by: 'squad' }], lingerMs: 10000 },
    },
    // In the recorded fights, 99% of the buildup of her Special Attacks and EX
    // Special Attacks had it.
    fullZap: { on: [{ opening: true }], ms: 'fight' },
    grenadeHit: {
      on: [{ hit: ['basic', 'special', 'exSpecial'], attribute: 'electric' }],
      ms: 8000,
    },
    // Counts every use, because she always has the Zap again by then.
    zapConsumed: cast(anySpecial, 25000),
  },
  Harumasa: {
    electro_blitz: {
      on: [{ cast: chainUlt }],
      ms: 'fight',
      end: {
        on: [{ row: ['DashAttackHitenNoTsuruSlash'] }],
        uses: 7,
        lingerMs: 1500,
      },
    },
    enemy_anomaly: { while: { anomaly: 'any' } },
    focus: cast(exChainUlt, 12000),
    // Assumes critical hits. His Potential can extend this, which isn't covered.
    gleaming_edge: {
      on: [
        { row: ['DashAttackHitenNoTsuruSlash'] },
        { hit: ['ult'], stacks: 6 },
      ],
      ms: 5000,
      max: 6,
    },
    haOtoNoYa: {
      on: (['any', 'stun'] as const).map((during) => ({
        row: ['BasicAttackHaOtoNoYa'],
        during,
      })),
      ms: 12000,
    },
  },
  Hugo: {
    // Other charged shots share their rows with normal ones.
    charged_shot_hit: rows(['ChainAttackTrickOfFate'], 15000),
    dark_abyss_reverb: rows(['ChainAttackTrickOfFate'], 6000),
  },
  Jane: {
    assault_or_disorder_triggered: {
      on: [
        { anomaly: 'physical', by: 'squad' },
        { hit: ['disorder'], by: 'squad' },
      ],
      ms: 15000,
    },
    enemy_suffering_anomaly: { while: { anomaly: 'any' } },
    gnawed: hits('any', 10000),
    // Attacks use it up and refill it. In four recorded fights, it lasted 16s to
    // 26s after the latest Chain Attack or Ultimate, with a median of 19s. Some
    // attacks need it, so it's on when they hit and still after that.
    passion: {
      on: [
        { cast: chainUlt },
        { anomaly: 'physical', by: 'squad', mindscape: 6 },
        {
          row: [
            'BasicAttackSalchowJump',
            'DashAttackPhantomThrust',
            'DodgeCounterSwiftShadowDance',
            'EXSpecialAttackAerialSweepOnslaught',
          ],
          ms: KEEP,
          needsIt: true,
        },
      ],
      ms: 19000,
    },
  },
  JuFufu: {
    chain_hit: hits(['chain'], 30000),
    tigers_roar: rows(['ChainAttackSuppressingTigerCauldron'], 30000),
    tigers_roar_hit: {
      on: [{ hit: 'any', by: 'squad', with: 'tigers_roar' }],
      ms: 'stun',
    },
  },
  Kafka: {
    // These need Hunter's Overture, which then stays for a while.
    hunters_overture: rows(
      [
        'SpecialAttackNocturneHuntDelirium',
        'EXSpecialAttackNocturneHuntRecitative',
        'EXSpecialAttackNocturneHuntAria',
      ],
      20000
    ),
    no_electric_anomaly: {
      on: [
        {
          row: ['EXSpecialAttackNocturneHuntAria'],
          outside: 'electric',
          needsIt: true,
        },
      ],
      ms: 50,
    },
    m6_after_ult: {
      on: [{ cast: ['ult'] }],
      ms: 'fight',
      end: {
        on: [
          {
            row: [
              'EXSpecialAttackNocturneHuntRecitative',
              'EXSpecialAttackNocturneHuntAria',
            ],
          },
        ],
        uses: 6,
      },
    },
  },
  Koleda: {
    charge: {
      on: [{ row: ['BasicAttackSmashNBash_5'] }],
      ms: 'fight',
      max: 2,
      oncePerAction: true,
      end: {
        on: [{ row: ['ChainAttackNaturalDisaster', 'UltimateHammerquake'] }],
        lingerMs: 3000,
      },
    },
    exSpecial_debuff: {
      on: [{ row: ['EXSpecialAttackBoilingFurnace'] }],
      ms: 'stun',
      max: 2,
      oncePerAction: true,
    },
    // The enhanced Basic Attack already had both in 14 of 15 recorded uses.
    furnaceFire: {
      on: [{ row: ['BasicAttackSmashNBash_5'], stacks: 2, needsIt: true }],
      ms: 40000,
      max: 2,
      oncePerAction: true,
    },
  },
  Lighter: {
    collapse: rows(
      [
        'BasicAttackLFormThunderingFist_14',
        'BasicAttackLFormThunderingFist_15',
      ],
      'stun'
    ),
    elation: {
      on: [
        {
          row: [12, 13, 14, 15].map(
            (i) => `BasicAttackLFormThunderingFist_${i}`
          ),
        },
        { cast: ['chain'], by: 'squad', refreshes: true },
      ],
      ms: 30000,
      max: 20,
    },
    morale_burst_hit: rows(
      [
        'BasicAttackLFormThunderingFist_12',
        'BasicAttackLFormThunderingFist_13',
      ],
      30000
    ),
  },
  Lucia: {
    // Every Harmony
    darkbreaker: {
      on: [
        { cast: exChainUlt },
        { hit: ['aftershock'] },
        { row: ['AssistFollowUpHarmonyOfPaintedDreams', ...luciaUpgrades] },
      ],
      ms: 20000,
    },
    // An upgrade gives Echo from Mindscape 1 on, which starts it once more.
    dreamersNurseryRhyme: {
      on: [
        { row: luciaUpgrades, mindscape: 1, ms: 24000 },
        { row: luciaUpgrades },
        { hit: ['aftershock'] },
      ],
      ms: 12000,
    },
    etherVeil: kitStates.Lucia!.etherVeil!,
    otherEtherVeil: { while: 'etherVeil' },
  },
  Lucy: {
    // A Line Drive and a Fly Ball
    cheerOn: {
      on: [
        { row: ['EXSpecialAttackHomeRun_0'] },
        { row: ['EXSpecialAttackHomeRun_1'], ms: 15000 },
        { cast: chainUlt, mindscape: 2 },
      ],
      ms: 10000,
      prolong: {
        on: { hit: ex, by: 'others', mindscape: 6 },
        ms: 5000,
        times: 3,
      },
    },
  },
  Lycaon: {
    charged_hits: {
      on: [
        {
          row: [1, 3, 5, 7, 9, 10].map((i) => `BasicAttackMoonHunter_${i}`),
        },
      ],
      ms: 12000,
      max: 5,
    },
    exSpecial_assistFollowUp_hit: hits(['exSpecial', 'assistFollowUp'], 30000),
    // Encircle Prey is the only way for him to attack off the field.
    glacialRush: { while: 'offField' },
    stunned_enemy_hit: { on: [{ hit: 'any', during: 'stun' }], ms: 'stun' },
  },
  Manato: {
    assistFollowUpHitsEnemy: {
      on: [{ hit: ['assistFollowUp'] }],
      ms: 8000,
      max: 5,
    },
    // The attacks that cost HP, for as long as he has more than 30%
    consumingHp_consecutiveStrikes: {
      on: [
        {
          row: [
            'BasicAttackBlazingWindMistySlash',
            'AssistFollowUpLoneShadowBreakingFang_1',
          ],
          needsIt: true,
        },
      ],
      ms: 100,
    },
    // In 1% of his Max HP. An Assist Follow-Up has up to seven slashes for 2%.
    hpTallied: {
      on: [
        { opening: true, stacks: 10 },
        { row: ['BasicAttackBlazingWindMistySlash'], stacks: 3.5 },
        { row: ['AssistFollowUpLoneShadowBreakingFang_1'], stacks: 14 },
        { row: ['SpecialAttackReturnToAshes_1'], stacks: 10 },
      ],
      ms: 'fight',
      max: 50,
      oncePerAction: true,
    },
    // 100 or 75 Blazing Heart, of which 3.3 are used up per second. Some skills
    // need this state, so it's still on after they hit. Players can charge before
    // the fight. At Mindscape 6, four recorded fights never lost it.
    moltenEdge: {
      on: [
        { opening: true, mindscape: 6, ms: 'fight' },
        { opening: true },
        {
          row: [
            'BasicAttackBlazingWindMistySlash',
            'EXSpecialAttackReturnToAshesFall',
          ],
          ms: KEEP,
        },
        { row: ['SpecialAttackReturnToAshes_1'] },
        { cast: ['defensiveAssist'], ms: 22700 },
      ],
      ms: 30300,
    },
  },
  Miyabi: {
    // Each level of the charge uses two.
    fallen_frost: {
      on: [0, 1, 2].map((level) => ({
        row: [`BasicAttackShimotsuki_${level}`],
        stacks: 2 * (level + 1),
        needsIt: true,
      })),
      ms: 3000,
      max: 6,
    },
    // Only for the next Shimotsuki Stance. In five recorded fights, 92% to 97% of
    // its damage had this.
    disorder_triggered: {
      on: [{ hit: ['disorder'], by: 'squad' }],
      ms: 'fight',
    },
    frostburn: { on: [{ anomaly: 'ice' }], ms: 'anomaly' },
    // The hit that starts it already builds up more.
    // https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/JsonBytes/NewAbility/AvatarAbility/UnagiAbility/Unagi_UniqueSkill.json
    icefire: {
      on: [{ hit: 'any', attribute: 'ice', outside: 'ice', needsIt: true }],
      ms: 30000,
      end: { on: [{ anomaly: 'ice', by: 'squad' }] },
    },
    level_3_charge_hit: {
      on: [{ row: ['BasicAttackShimotsuki_2'], during: 'ice' }],
      ms: 10000,
    },
    ult_used: cast(['ult'], 12000),
  },
  NangongYu: {
    coreBuff: rows(
      [
        'BasicAttackAdorableExplosiveImpact',
        'EXSpecialAttackTheUnbearableWeightOfLove',
      ],
      30000
    ),
    etherVeil: delusionReprise,
    m1Debuff: rows(
      [
        'BasicAttackAdorableExplosiveImpact',
        'EXSpecialAttackTheUnbearableWeightOfLove',
      ],
      40000
    ),
    misstep: rows(
      [
        'BasicAttackAdorableExplosiveImpact_2',
        'BasicAttackAdorableExplosiveImpact_3',
        'UltimateMeteorShower',
      ],
      'stun'
    ),
    // Always on for the hits that skip the first one. In eight recorded fights,
    // about 80% of all second and 90% of all third hits had it, and nearly no
    // first ones.
    preciseCharging: {
      on: [
        {
          row: [1, 2, 3].map(
            (hit) => `BasicAttackAdorableExplosiveImpact_${hit}`
          ),
          needsIt: true,
        },
      ],
      ms: 1000,
    },
  },
  Nekomata: {
    // Dodge: Disappearing Tail also counts, but deals no damage.
    assaults_inflicted: {
      on: [{ anomaly: 'physical', by: 'squad' }],
      ms: 30000,
      max: 2,
    },
    chain_ult_used: { on: [{ cast: chainUlt }], ms: 'fight', max: 3 },
    dodgeCounter_quickAssist_hit: hits(['dodgeCounter', 'quickAssist'], 40000),
    exSpecials_used: {
      on: [{ cast: ex }],
      ms: 15000,
      max: 2,
      timers: 'separate',
    },
    pawpad_ambush: rows(['DodgeCounterFluffyPiercingClaw'], 40000),
  },
  Nicole: {
    // Her Dash Attack was enhanced for 617 of 642 recorded hits.
    bulletsOrFieldHit: {
      on: [
        { row: ['BasicAttackDoAsIPlease', 'DashAttackJackInTheBox'] },
        { hit: ['special', 'exSpecial', 'chain', 'ult'] },
      ],
      ms: 3500,
    },
    fieldHitsEnemy: {
      on: [
        {
          row: [
            'EXSpecialAttackStuffedSugarcoatedBullet_2',
            'ChainAttackEtherShellacking_1',
            'UltimateEtherGrenade_1',
          ],
        },
      ],
      ms: 12000,
      max: 10,
    },
  },
  Norma: {
    // Holding the button can extend this, which isn't covered.
    enNahBarrage: rows(['EXSpecialAttackEnNahBarrage'], 32000),
    // Counts her creations, but not the Bangboo
    techDivide: { on: [{ hit: 'any' }], ms: 'stun', max: 10, everyMs: 500 },
    warheadHit: rows(
      [
        ...[1, 2, 4, 5].map((i) => `EXSpecialAttackEnNahBarrage_${i}`),
        'EXSpecialAttackExplosiveExperiment',
      ],
      15000
    ),
  },
  OrphieMagus: {
    ultUsed: cast(['ult'], 45000),
    zeroedIn: {
      on: [
        { row: ['EXSpecialAttackHeatCharge'], mindscape: 4, ms: 16000 },
        { row: ['EXSpecialAttackHeatCharge'] },
      ],
      ms: 12000,
      prolong: {
        on: { hit: ['aftershock'], by: 'squad' },
        ms: 4000,
        times: 5,
      },
    },
  },
  PanYinhu: {
    // Every hit adds its whole time.
    depleted_qi: {
      on: [
        { row: ['SpecialAttackTouchOfDeath'], mindscape: 2, ms: 12000 },
        { row: ['SpecialAttackTouchOfDeath'] },
      ],
      ms: 10000,
      extend: { capMs: 300000 },
    },
    // For the member who enters with the Quick Assist that this triggers
    meridian_flow: rows(['EXSpecialAttackMountainousPulseStrike'], 25000),
  },
  Phoenix: {
    sear: {
      on: [{ hit: ['anomaly', 'disorder', 'vortex', 'abloom'], by: 'squad' }],
      ms: 20000,
    },
  },
  Piper: {
    // Mindscape 1 gives another stack for half of the hits.
    power: {
      on: [
        ...[
          { mindscape: 6, ms: 16000 },
          { mindscape: 1, ms: 12000 },
        ].flatMap((from) => [
          { row: ['EXSpecialAttackEngineSpin'], stacks: 1.5, ...from },
          { row: ['SpecialAttackTireSpin'], stacks: 0.5, ...from },
          { hit: ['ult'] as const, stacks: 1.5, ...from },
        ]),
        { row: ['EXSpecialAttackEngineSpin'] },
        { hit: ['ult'] },
      ],
      ms: 12000,
      max: 30,
      before: { mindscape: 1, max: 20 },
    },
  },
  Promeia: {
    exSpecialUsed: cast(ex, 30000),
    presumptionOfGuilt: hits(ex, 30000),
  },
  Pulchra: {
    binding_trap: {
      on: [
        {
          row: [
            'SpecialAttackRendingClawNightmareShadow',
            'EXSpecialAttackRendingClawFlashstep',
          ],
        },
        { hit: ['assistFollowUp', 'chain', 'ult'] },
      ],
      ms: 15000,
    },
  },
  Pyrois: {
    // The first hit of another Attribute contaminates a Windswept enemy.
    contamination: { while: { anomaly: 'wind' } },
    mirage: rows(['UltimateTotalAnnihilation'], 21000),
    // Contamination gives more than she spends. In 20 recorded fights, 291 of 317
    // fourth hits of Celestial Light had a stack.
    radiantEdgeStacks: {
      on: [
        { anomaly: 'wind', by: 'squad', mindscape: 6, stacks: 3 },
        { row: ['UltimateUnboundSwordstorm'], mindscape: 6, stacks: 3 },
      ],
      ms: 'fight',
      max: 3,
    },
    sunflare: rows(['UltimateTriumphantReturn'], 200000),
  },
  Qingyi: {
    moonlit_blossoms_hit: rows(['BasicAttackEnchantedMoonlitBlossoms'], 15000),
    // Rush attacks and perfect dodges give more, which isn't covered.
    subjugation: {
      on: [{ row: ['BasicAttackEnchantedMoonlitBlossoms_1'], stacks: 5 }],
      ms: 'stun',
      max: 20,
      oncePerAction: true,
    },
  },
  // Leaving the field needs full Floating Radiance. In 12 recorded fights, the
  // bonus was on for at least 96% of the damage. How long the state itself lasts
  // isn't known, so this is only what stays after it.
  Remielle: {
    // She enters Phase Flow by leaving after one of these. In twelve recorded
    // fights the buff was on for all of the damage.
    phaseFlow: {
      on: [{ leave: true }, { cast: anySpecial }],
      ms: 60000,
      level: 2,
    },
    // Lumiflux Buildup isn't simulated. She nearly always keeps some on the
    // enemy, so every Anomaly is Refringed. In twelve recorded fights, 92% of the
    // other members' hits had the buildup bonus of Prismatic. Rainbow's End
    // doesn't apply any: in six fights that open with it, the next EX Special
    // Attack or Fleeting Grace started Prismatic.
    prismatic: { on: lumifluxBuildup, ms: 'fight' },
    refringed: { on: lumifluxBuildup, ms: 'fight' },
  },
  Rina: {
    active_char: { on: [{ enter: true }], ms: 12000, everyMs: 18000 },
    exSpecial_chain_ult_hit: hits(exChainUlt, 8000),
    // The game doesn't say when Drusilla and Anastella return. In recorded
    // fights the next order nearly always came first. Without one, they stayed
    // for 23s to 24s after the first kind of skill in four cases and for 6s and
    // 14s in two, and for 13s after the second kind.
    minions_onField: {
      on: [
        { cast: exChainUlt, ms: 20000 },
        {
          cast: ['basic', 'dash', 'special', 'dodgeCounter', 'quickAssist'],
        },
      ],
      ms: 9000,
    },
    shocked_enemy: { while: { anomaly: 'electric' } },
    // Holds for the usual distance between the squad and the enemy.
    within_10m: { on: [{ opening: true }], ms: 'fight' },
  },
  Robin: {
    // She nearly always has an Accent Beat when she leaves.
    accentBeat: { on: [{ leave: true }], ms: 95000 },
    aftershock: hits(['aftershock'], 20000),
    // It lasts 80s, and lingers for 15s when it runs out as well.
    guardianAria: {
      on: [{ leave: true }],
      ms: 95000,
      end: { on: [{ enter: true }], lingerMs: 15000 },
    },
    // Whenever one of these gives a Harmonic Shield
    rousingAria: rows(harmonicShield, 20000),
  },
  Roxy: {
    chillHits: rows(['EXSpecialAttackDontCatchAChill'], 'stun'),
    // A Cleanse renews it, which hardly matters at 50 seconds.
    contamination: { on: [{ anomaly: 'wind', by: 'squad' }], ms: 50000 },
    enemyHit: { on: [{ hit: 'any', by: 'squad' }], ms: 'stun' },
    exSpecialUsed: cast(ex, 50000),
    kindlyHits: rows(['EXSpecialAttackKindlyRestInPeace'], 50000),
  },
  Seed: {
    directStrike: { on: [{ opening: true }, { cast: ex }], ms: 40000 },
    onslaught: {
      on: [
        { opening: true },
        { cast: ex, by: 'others', specialty: ['attack'] },
      ],
      ms: 40000,
    },
  },
  Seth: {
    chain_finish_hit: {
      on: [
        { hit: ['chain'] },
        { row: ['BasicAttackLightningStrikeElectrified_1'] },
      ],
      ms: 20000,
    },
  },
  Severian: {
    // Perfect dodges also count, but depend on the enemy.
    dodgeBasic: rows(['BasicAttackAzureWindsShadowhunt'], 25000),
    inCombat: { on: [{ enter: true }], ms: 30000 },
  },
  Sigrid: {
    aerialPatrolSpear: { on: unbridledSpear, ms: 8000 },
    // The first hit of another Attribute contaminates a Windswept enemy.
    contamination: { while: { anomaly: 'wind' } },
    skyKnight: { on: unbridledSpear, ms: 8000 },
    tempered: cast(['chain'], 50000),
  },
  Soldier0Anby: { markedWithSilverStar: hits('any', 'fight') },
  Soldier11: {
    charge_consumed: {
      on: [{ cast: exChainUlt }],
      ms: 'fight',
      end: {
        on: [
          { row: ['BasicAttackFireSuppression', 'DashAttackFireSuppression'] },
        ],
        uses: 8,
        lingerMs: 1500,
      },
    },
    m2_stacks: {
      on: [
        { row: ['BasicAttackFireSuppression', 'DashAttackFireSuppression'] },
      ],
      ms: 15000,
      max: 12,
      timers: 'separate',
      oncePerAction: true,
    },
  },
  Soukaku: {
    flyTheFlag: {
      on: [
        {
          row: ['SpecialAttackRally_0', 'SpecialAttackRally_1'],
          mindscape: 1,
          ms: 30000,
        },
        { hit: chainUlt, mindscape: 1, ms: 30000 },
        { row: ['SpecialAttackRally_0', 'SpecialAttackRally_1'] },
        { hit: chainUlt },
      ],
      ms: 22000,
    },
    flyTheFlagHit: {
      on: [
        { row: ['SpecialAttackRally_0', 'SpecialAttackRally_1'] },
        { hit: chainUlt },
      ],
      ms: 8000,
    },
    masked: cast(['ult'], 15000),
  },
  StarlightBilly: {
    // The finishers use two of up to six. In a recorded fight, all 16 had them.
    brilliantStarlight: {
      on: [
        {
          row: ['EXSpecialAttackCoolWheelie', 'BasicAttackKnightsTechnique_3'],
        },
        { hit: ['chain'] },
      ],
      ms: 'fight',
      max: 2,
      oncePerAction: true,
    },
    turbocharged: {
      on: [
        {
          row: [
            'EXSpecialAttackRockingFootwork',
            'EXSpecialAttackHighTractionWheels',
          ],
        },
        { row: ['SpecialAttackDriveSuppression'], during: 'stun' },
      ],
      ms: 'fight',
      end: { on: [{ row: ['EXSpecialAttackCoolWheelie'] }], lingerMs: 1500 },
    },
    driveSuppression: rows(['SpecialAttackDriveSuppression'], 45000),
    exSpecialHit: hits(ex, 45000),
    m4Stacks: {
      on: [{ row: ['SpecialAttackDriveSuppression'] }],
      ms: 45000,
      max: 2,
      oncePerAction: true,
    },
    starlight: {
      on: [
        {
          row: ['EXSpecialAttackCoolWheelie', 'BasicAttackKnightsTechnique_3'],
        },
        { hit: chainUlt },
      ],
      ms: 45000,
      max: 2,
      oncePerAction: true,
    },
  },
  Sunbringer: {
    allWishesUnited: {
      on: [
        { opening: true },
        { cast: exChain },
        {
          row: [
            'BasicAttackFlagbearerGatheringBlades',
            'DashAttackExpeditionShadowrealmAssault',
          ],
        },
      ],
      ms: 45000,
    },
    // Controlling Dracaene stops the time too, which isn't covered.
    eternalDay: {
      on: [
        { opening: true },
        { cast: ex },
        { row: ['BasicAttackFlagbearerGatheringBlades'] },
      ],
      ms: 20000,
      onField: true,
    },
  },
  Sunna: {
    afterUltimate: cast(['ult'], 60000),
    angelicChordination: rows(['EXSpecialAttackBubblegumBarrage'], 40000),
    catsGazeStacks: {
      on: [{ row: ['catsGaze'], by: 'squad' }],
      ms: 40000,
      max: 3,
    },
    daydreamersCounterpoint: {
      on: [{ hit: 'any', by: 'squad', with: 'etherVeil' }],
      ms: 40000,
    },
    etherVeil: kitStates.Sunna!.etherVeil!,
    focusedCreation: cast(ex, 8000),
    otherEtherVeil: { while: 'etherVeil' },
  },
  Trigger: {
    aftershock_hit: hits(['aftershock'], 5000),
    hunters_gaze: {
      on: [
        { hit: ['aftershock'] },
        { row: ['BasicAttackSilencedShot_2'], stacks: 2 },
      ],
      ms: 10000,
      max: 4,
      oncePerAction: true,
    },
  },
  Velina: {
    // Chromatic Tint gives a cyclone the Contaminated attribute. Lumiflux, the
    // last one, isn't timed.
    chromaticTint: { while: { contaminatedBy: contaminatedAttributes } },
    cyclone_electric: tintedCyclone('electric'),
    cyclone_ether: tintedCyclone('ether'),
    cyclone_fire: tintedCyclone('fire'),
    cyclone_ice: tintedCyclone('ice'),
    cyclone_physical: tintedCyclone('physical'),
    cyclone_wind: rows(['SweepingCyclone'], 35000),
    exSpecialAtk: cast(ex, 40000),
  },
  Vivian: {
    featherbloom_stacks: {
      // It hits five times.
      on: [{ row: ['BasicAttackFeatherbloom'], stacks: 0.2 }],
      ms: 30000,
      max: 3,
    },
    fluttering_featherbloom_used: rows(vivianAttacks, 12000),
    // It only ends if no Anomaly is left 0.05s after the last one.
    // https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/JsonBytes/NewAbility/AvatarAbility/VivianAbility/Vivian_UniqueSkill.json
    prophecy: {
      on: [{ row: vivianAttacks, during: 'any' }],
      ms: 'anomalies',
    },
  },
  Yanagi: {
    // It starts with a stance change, not with the Basic Attack that profits. In
    // 14 recorded fights, these attacks changed the stance, and Ultimates didn't.
    // https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/JsonBytes/NewAbility/AvatarAbility/YanagiAbility/Yanagi_MathSkill.json
    basic_hit: cast([...anySpecial, 'chain', 'assistFollowUp'], 8000),
    clarity: { on: [{ anomaly: 'any', by: 'squad' }], ms: 15000 },
    exSpecial_used: hits(ex, 15000),
    exposed: { on: [{ anomaly: 'any' }, { hit: ['anomaly'] }], ms: 15000 },
    jougen: stance('StanceJougen', 'StanceKagen'),
    kagen: stance('StanceKagen', 'StanceJougen'),
    shinrabanshou: {
      on: [
        { row: ['EXSpecialAttackGekkaRuten'], mindscape: 6, ms: 30000 },
        { row: ['EXSpecialAttackGekkaRuten'] },
      ],
      ms: 15000,
    },
  },
  Yidhari: {
    erudition: { on: [{ starts: 'etherVeil' }], ms: 30000 },
    etherVeil: kitStates.Yidhari!.etherVeil!,
    // Charging leaves 25% HP. The bonus is already at its highest at 50%.
    missingHp: {
      on: [{ row: frostbiteEmbrace, stacks: 75 }],
      ms: 'fight',
      max: 75,
      oncePerAction: true,
    },
  },
  Yixuan: {
    meditation: cast(['ult'], 15000),
    tranquility: {
      on: [{ cast: ['ult'] }],
      ms: 'fight',
      max: 2,
      end: {
        on: [
          {
            row: [
              'EXSpecialAttackCloudShaper',
              'EXSpecialAttackAshenInkBecomesShadows',
            ],
          },
        ],
        lingerMs: 3000,
      },
    },
  },
  Yuzuha: {
    exSpecial_ult_hit: hits(exUlt, 40000),
    // 16s and 2s for each of the 12 usual skill levels
    sweet_scare: {
      on: [{ hit: exUlt, heavy: true }],
      ms: 40000,
    },
    tanuki_wish: hits(exUlt, 40000),
  },
  Zhao: {
    // Three recorded fights only fit with the full charge of 5s.
    chargeTime: { on: [{ opening: true, stacks: 5 }], ms: 'fight', max: 5 },
    etherVeilWellspring: zhaoWellspring,
    inEtherVeil: { while: 'etherVeil' },
    offField: { on: [{ leave: true }], ms: 50000 },
    // These heal the squad over time.
    recoversHp: cast(anySpecial, 50000),
    wellspringAtkLingers: { on: [{ starts: 'etherVeil' }], ms: 50000 },
  },
  ZhuYuan: {
    ex_chain_ult_used: cast(exChainUlt, 10000),
    shotshells_hit: {
      on: [
        {
          row: [
            'BasicAttackPleaseDoNotResist',
            'DashAttackOverwhelmingFirepower',
          ],
        },
      ],
      ms: 5000,
      max: 5,
    },
  },
}

/**
 * Actions that go on with each other as they do with themselves. Kafka's
 * Nocturne Hunt only ends with its last attack if no other one follows.
 */
export const sameRow: readonly (readonly string[])[] = [
  [
    'Kafka.EXSpecialAttackNocturneHuntAria',
    'Kafka.EXSpecialAttackNocturneHuntRecitative',
  ],
]

/**
 * Attacks of a kit that start by themselves. Recorded actions leave them out,
 * because they depend on teammates, Anomalies or a Mindscape.
 */
export const kitFollowUps: Partial<Record<CharacterKey, readonly FollowUp[]>> =
  {
    // Eye of the Storm summons a Sweeping Cyclone for 5s, also if an Ultimate
    // cuts it short. A Vortex summons the other ones, see enemy.ts.
    Velina: ['SweepingCyclone_0', 'SweepingCyclone_1'].map((row) => ({
      row,
      on: [{ row: ['EXSpecialAttackWindShearEyeOfTheStorm'] }],
      oncePerAction: true,
      everyMs: 0,
      afterMs: 1000,
      burst: { times: 10, gapMs: 500 },
      heavy: true,
    })),
    // The text gives the time.
    Alice: [
      {
        row: 'core_tick_dmg',
        while: { anomaly: 'physical' },
        everyMs: 950,
      },
    ],
    // The text limits Afterburn to one every 1.5s, or 1.35s from Potential Lv. 2
    // on. Five recorded fights had 98 to 118 of them. Without her Heat, this
    // doesn't notice when it runs out.
    // https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1171.json
    Burnice: [
      {
        row: 'core_afterburn_dmg',
        on: [{ hit: 'any', by: 'others' }],
        // These give Scorched.
        // https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/JsonBytes/NewAbility/AvatarAbility/BurniceAbility/Burnice_UniqueSkill.json
        since: [{ hit: exChainUlt }, { row: ['BasicAttackMixedFlameBlend'] }],
        everyMs: 1500,
        faster: { potential: 2, everyMs: 1350 },
      },
      // The last hit of the Finishing Move adds one that ignores the limit.
      // https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1171.json
      {
        row: 'core_afterburn_dmg',
        on: [{ row: ['BasicAttackMixedFlameBlend_1'], heavy: true }],
        everyMs: 0,
      },
      // The text gives both limits. No recorded fight has Mindscape 6.
      {
        row: 'm6_additional_afterburn_dmg',
        on: [
          {
            row: ['EXSpecialAttackIntenseHeatStirringMethodDoubleShot'],
            mindscape: 6,
          },
        ],
        everyMs: 500,
      },
      {
        row: 'm6_burn_dmg',
        on: [
          {
            row: ['EXSpecialAttackIntenseHeatStirringMethodDoubleShot_1'],
            during: 'fire',
            mindscape: 6,
          },
        ],
        everyMs: 20000,
      },
    ],
    // The text allows one a second, up to 12 for an ally who enters with an
    // Ultimate instead of a Chain Attack. In two recorded fights, nine of ten of
    // these Ultimates had 12, 1.2s apart.
    // https://assets.analytics.moe/runs/run_1795952298167_pkeaq2n
    // https://assets.analytics.moe/runs/run_1796053738296_mus3uda
    Dialyn: [
      {
        row: 'm6_dmg',
        on: [{ cast: ['ult'], by: 'others', during: 'stun', mindscape: 6 }],
        everyMs: 10000,
        burst: { times: 12, gapMs: 1200 },
      },
    ],
    // The text gives the number.
    Harumasa: [
      {
        row: 'm6_dmg',
        on: [{ row: ['BasicAttackHaOtoNoYa'], mindscape: 6 }],
        nth: 12,
        everyMs: 0,
      },
    ],
    // The text has no times. In two recorded fights, every explosion came 0.81s
    // after a heavy attack, and never within 0.5s of the previous one.
    // https://assets.analytics.moe/runs/run_1793285730303_yqd51zn
    // https://assets.analytics.moe/runs/run_1791770115104_r4uc9j0
    Lucy: [
      {
        row: 'm6_dmg',
        on: [
          {
            hit: ex,
            heavy: true,
            by: 'others',
            with: 'cheerOn',
            mindscape: 6,
          },
        ],
        afterMs: 810,
        everyMs: 500,
      },
    ],
    // Icefire is always back before the next Frostbite. In five recorded fights,
    // each of the 11 or 12 Frostbites had one.
    Miyabi: [
      {
        row: 'core_frostburnBreak_dmg',
        on: [{ anomaly: 'ice' }],
        everyMs: 0,
      },
    ],
    // The text gives the time.
    Nekomata: [
      {
        row: 'super_mean_pawprint_dmg',
        on: [{ hit: 'any', with: 'pawpad_ambush' }],
        everyMs: 1000,
      },
    ],
    // The text gives the times. In three recorded fights, all 14 Stuns had nine
    // missiles, 0.35s to 6.35s after they started.
    Norma: [
      {
        row: 'm6_dmg',
        on: [{ stun: true, mindscape: 6 }],
        afterMs: 350,
        everyMs: 30000,
        burst: { times: 9, gapMs: 750 },
      },
      // In 156 recorded fights, volleys started 2.0s, 4.1s, 6.0s and 7.7s after a
      // Stun or Chain Attack. Each has four missiles, 19 or 20 frames apart, whose
      // kind depends on the Stun:
      // https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Norma_WeaponWhite_MissileManager.json
      {
        row: 'EXSpecialAttackExplosiveExperiment_0',
        stunRow: 'EXSpecialAttackExplosiveExperiment_1',
        while: 'missileBay',
        everyMs: 1900,
        hits: [0, 320, 650, 980].map((afterMs) => ({
          afterMs,
          share: 0.25,
          heavy: true,
        })),
      },
    ],
    Phoenix: [{ row: 'core_dmg', while: 'sear', everyMs: 8000 }],
    // "A Giant Windstorm is generated at the target's location every 3s, for a total
    // of 2 additional Giant Windstorms." In 13 recorded fights, 81 throws of the
    // hammer had 243 of them, each with seven hits.
    Roxy: [
      {
        row: 'EyeOfTheStorm_2',
        on: [
          { row: ['SpecialAttackForgiveMeForNotSeeingYouOff'], mindscape: 6 },
        ],
        oncePerAction: true,
        everyMs: 0,
        hits: [3250, 6250].flatMap((from) =>
          Array.from({ length: 7 }, (_, i) => ({
            afterMs: from + 150 * i,
            share: 1 / 7,
          }))
        ),
        notCast: true,
      },
    ],
    // How often depends on marks and Claws that nothing here tracks. These are
    // the median times between two of them in 16 recorded fights.
    Sunna: [
      {
        row: 'catsGaze',
        on: [
          {
            hit: 'any',
            heavy: true,
            by: 'others',
            specialty: ['attack', 'anomaly'],
          },
        ],
        since: [{ hit: 'any' }],
        everyMs: 4750,
        stunEveryMs: 2220,
        dealtByTrigger: true,
      },
    ],
    Vivian: [
      {
        row: 'core_prophecy_dmg',
        while: 'prophecy',
        everyMs: 550,
        restarts: [{ row: vivianAttacks }],
      },
      // The first heavy hit of an EX Special Attack or an Anomaly came with 2,405
      // of 2,458 in 51 recorded fights.
      {
        row: 'BasicAttackFeatherbloom_0',
        on: [
          { hit: ex, by: 'squad', heavy: true },
          { anomaly: 'any', by: 'others' },
        ],
        except: secondParts,
        oncePerAction: true,
        everyMs: 0,
        // The median times of 528 recorded ones
        hits: [0, 140, 295, 450, 595].map((afterMs) => ({
          afterMs,
          share: 0.2,
          heavy: true,
        })),
        points: guardFeathers,
      },
    ],
    // One for each attack, or two for those with a second part. The text gives
    // the 16 and the 20s, but no time between two. With 450ms, a replay of the
    // only recorded fight has 97 instead of 95.
    // https://assets.analytics.moe/runs/run_1795952298167_pkeaq2n
    Evelyn: [
      {
        row: 'm6_follow_up_dmg_',
        on: [{ hit: ['basic', 'dash', 'special', 'exSpecial'], mindscape: 6 }],
        everyMs: 450,
        points: {
          initial: 0,
          max: 16,
          gains: [{ on: { cast: chainUlt }, points: 16 }],
          ms: 20000,
        },
        notCast: true,
      },
    ],
    // Counts every Assault as critical, as all 140 in seven recorded fights
    // were. Those Janes had an Anomaly Proficiency of 342 and more.
    // https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/JsonBytes/NewAbility/AvatarAbility/JaneDoe_UniqueSkill.json
    Jane: [
      {
        row: 'm6_additional_dmg',
        on: [
          { anomaly: 'physical', by: 'squad', with: 'gnawed', mindscape: 6 },
        ],
        afterMs: 50,
        everyMs: 0,
      },
    ],
    // The text gives the time and the attacks, which don't include Dash Attacks.
    // No recorded fight has it.
    Lighter: [
      {
        row: 'm6_blazing_impact_dmg',
        on: [
          {
            hit: [
              'basic',
              'dodgeCounter',
              'special',
              'exSpecial',
              'assistSkill',
              'chain',
              'ult',
            ],
            heavy: true,
            mindscape: 6,
          },
        ],
        everyMs: 8000,
      },
      // The more powerful Finishing Move adds one that ignores the limit.
      {
        row: 'm6_blazing_impact_dmg',
        on: [
          {
            row: ['BasicAttackLFormThunderingFist_15'],
            heavy: true,
            mindscape: 6,
          },
        ],
        everyMs: 0,
      },
    ],
    Soldier0Anby: [
      // Mindscape 1 adds three to each EX Special Attack, with a Thunder Smite.
      {
        row: 'SpecialAttackAzureFlash_0',
        on: [{ row: ['EXSpecialAttackSunderingBolt'], mindscape: 1 }],
        oncePerAction: true,
        everyMs: 0,
        hits: [
          { afterMs: 141, heavy: true },
          { afterMs: 343, heavy: true },
          { afterMs: 546, heavy: true },
          { afterMs: 546, row: 'SpecialAttackThunderSmite_0', heavy: true },
        ],
      },
      // One for every sixth White Thunder. In the recorded fight, 114 of them
      // had 19. Those of Mindscape 1 count too, so two of its attacks have one.
      // https://assets.analytics.moe/runs/run_1793291406932_cjvdxfl
      {
        row: 'm6_additional_dmg',
        on: [{ row: ['SpecialAttackAzureFlash_0'], mindscape: 6 }],
        oncePerAction: true,
        nth: 6,
        everyMs: 0,
        heavy: true,
      },
      {
        row: 'm6_additional_dmg',
        on: [{ row: ['EXSpecialAttackSunderingBolt'], mindscape: 6 }],
        oncePerAction: true,
        nth: 2,
        everyMs: 0,
        afterMs: 546,
        heavy: true,
      },
    ],
    // The next Harmonizing Shot after she enters or extends Coordinated Support.
    // In six recorded fights without the Mindscape, that shot came 2.8s after
    // all 29 EX Special Attacks and 0.98s after all 15 Ultimates (medians).
    // https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Trigger_Talent_03.json
    Trigger: [
      ...(
        [
          ['exSpecial', 2800],
          ['ult', 980],
        ] as const
      ).map(
        ([kind, afterMs]): FollowUp => ({
          row: 'm4_disconnect_dmg',
          on: [{ cast: [kind], mindscape: 4 }],
          afterMs,
          everyMs: 0,
        })
      ),
      // The text gives the time. Her rounds aren't counted: in the same fights,
      // 45 of 49 possible ones would have had one.
      {
        row: 'm6_armor_break_rounds_dmg',
        on: [{ row: ['BasicAttackSilencedShot'], mindscape: 6 }],
        everyMs: 200,
      },
    ],
    Yixuan: [
      // The lightning when a Perfect Assist switches her out. In five recorded
      // fights, all 45 of these had one, a median of 1.13s after the switch.
      {
        row: 'ability_dmg',
        on: [{ cast: ['defensiveAssist', 'evasiveAssist'], by: 'others' }],
        afterMs: 1130,
        everyMs: 0,
      },
      // The text gives the time. In the game data, only heavy hits start it.
      // https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/YiXuan_Talent_01.json
      {
        row: 'm1_dmg',
        on: [{ hit: 'any', heavy: true, by: 'squad', mindscape: 1 }],
        everyMs: 6000,
      },
    ],
    // The texts give the points and the limits. In 44 recorded fights, 633 of 817
    // came within a second after they were possible again. Their hits always had
    // these times.
    // https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character/1411.json
    Yuzuha: [
      // In 100 recorded fights, 1,875 of 1,880 came with a heavy hit of the
      // active Agent. None does while her EX Special Attack goes on.
      // https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/_unsorted/Yuzuha_MapleScar.json
      {
        row: 'BasicAttackHardCandyShot_0',
        on: [
          {
            hit: 'any',
            heavy: true,
            by: 'others',
            byActive: true,
            offField: true,
          },
        ],
        pause: { on: { cast: ex }, ms: 1800 },
        everyMs: 8000,
        faster: { mindscape: 2, everyMs: 6000 },
        points: {
          initial: 3,
          max: 6,
          gains: [
            { on: { cast: exUlt }, points: 2 },
            { on: { cast: ['chain', 'defensiveAssist'] }, points: 1 },
            { on: { cast: ['chain'], by: 'others', mindscape: 2 }, points: 1 },
            { on: { cast: ['defensiveAssist'], mindscape: 4 }, points: 1 },
          ],
        },
        hits: [
          ...[420, 540, 670, 800].map((afterMs) => ({ afterMs, share: 0.15 })),
          { afterMs: 1730, share: 0.4, heavy: true },
          {
            afterMs: 1730,
            row: 'BasicAttackSugarburstSparklesMax_0',
            with: 'sweet_scare',
          },
        ],
      },
      {
        row: 'BasicAttackSugarburstSparklesMax_0',
        on: [
          {
            row: ['AssistFollowUpStuffedHardCandyShot'],
            heavy: true,
            with: 'sweet_scare',
          },
        ],
        oncePerAction: true,
        everyMs: 0,
      },
    ],
  }
