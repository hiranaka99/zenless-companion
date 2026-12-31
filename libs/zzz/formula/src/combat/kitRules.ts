import type { AttributeKey, CharacterKey } from '@zenless-companion/zzz/consts'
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
    { hit: ['chain', 'ult', 'quickAssist', 'assistFollowUp'] },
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
/** The other stance ends one, but its bonus stays for a while */
const stance = (own: string, other: string): EffectRule => ({
  on: [{ row: [own] }],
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
const vivianAttacks = [
  'BasicAttackFlutteringFrockSuspension',
  'EXSpecialAttackFlutteringFrockPlunge',
  'BasicAttackFeatherbloom',
]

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
// Other skills activate it with enough Frostbite Points.
const zhaoWellspring = rows(['EntrySkillBurstOfFrost'], 40000)
const frostbiteEmbrace = [
  'BasicAttackFrostbiteEmbrace',
  'BasicAttackCrushingStrike',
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
  // Lumiflux Buildup isn't simulated. The effects of a Refringe were on for at
  // least 94% of her damage in 12 recorded fights.
  Remielle: { refringe: hits('any', 0) },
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
  Burnice: {
    thermal_penetration: {
      on: [{ row: ['core_afterburn_dmg'] }],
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
  },
  Koleda: {
    exSpecial_debuff: {
      on: [{ row: ['EXSpecialAttackBoilingFurnace'] }],
      ms: 'stun',
      max: 2,
      oncePerAction: true,
    },
    // Counts one Furnace Fire for each enhanced Basic Attack.
    furnaceFire: {
      on: [{ row: ['BasicAttackSmashNBash_5'] }],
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
    // Her EX Special Attack, Chain Attack and Ultimate. Whims that Dream
    // upgrades count too, but nothing tells them apart.
    darkbreaker: cast(exChainUlt, 20000),
    dreamersNurseryRhyme: {
      on: [
        { hit: ['aftershock'] },
        { row: ['AssistFollowUpHarmonyOfPaintedDreams'] },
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
    stunned_enemy_hit: { on: [{ hit: 'any', during: 'stun' }], ms: 'stun' },
  },
  Manato: {
    assistFollowUpHitsEnemy: {
      on: [{ hit: ['assistFollowUp'] }],
      ms: 8000,
      max: 5,
    },
    // 100 or 75 Blazing Heart, of which 3.3 are used up per second. Some skills
    // need this state, so it's still on after they hit.
    moltenEdge: {
      on: [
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
    // Only for the next Shimotsuki Stance. In five recorded fights, 92% to 97% of
    // its damage had this.
    disorder_triggered: {
      on: [{ hit: ['disorder'], by: 'squad' }],
      ms: 'fight',
    },
    frostburn: { on: [{ anomaly: 'ice' }], ms: 'anomaly' },
    icefire: {
      on: [{ hit: 'any', attribute: 'ice', outside: 'ice' }],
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
    bulletsOrFieldHit: {
      on: [
        { row: ['BasicAttackDoAsIPlease', 'DashAttackJackInTheBox_1'] },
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
    depleted_qi: {
      on: [
        { row: ['SpecialAttackTouchOfDeath'], mindscape: 2, ms: 12000 },
        { row: ['SpecialAttackTouchOfDeath'] },
      ],
      ms: 10000,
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
    // other members' hits had the buildup bonus of Prismatic.
    prismatic: { on: [{ opening: true }], ms: 'fight' },
    refringed: { on: [{ opening: true }], ms: 'fight' },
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
    accentBeat: { on: [{ leave: true }], ms: 80000 },
    aftershock: hits(['aftershock'], 20000),
    guardianAria: {
      on: [{ leave: true }],
      ms: 80000,
      end: { on: [{ enter: true }], lingerMs: 15000 },
    },
    // Whenever one of these gives a Harmonic Shield
    rousingAria: rows(harmonicShield, 20000),
  },
  Roxy: {
    chillHits: rows(['EXSpecialAttackDontCatchAChill'], 'stun'),
    // Cleanse counts too, but no event stands for it.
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
    // Chromatic Tint gives a cyclone the Contaminated attribute.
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
      on: [{ row: ['BasicAttackFeatherbloom'] }],
      ms: 30000,
      max: 3,
    },
    fluttering_featherbloom_used: rows(vivianAttacks, 12000),
    prophecy: {
      on: [{ row: vivianAttacks, during: 'any' }],
      ms: 'anomaly',
    },
  },
  Yanagi: {
    basic_hit: hits(['basic'], 8000),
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
  Yixuan: { meditation: cast(['ult'], 15000) },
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
    wellspringAtkLingers: rows(['EntrySkillBurstOfFrost'], 50000),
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
 * Attacks of a kit that start by themselves. Recorded actions leave them out,
 * because they depend on teammates, Anomalies or a Mindscape.
 */
export const kitFollowUps: Partial<Record<CharacterKey, readonly FollowUp[]>> =
  {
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
        on: { hit: 'any', by: 'others' },
        since: { hit: 'any' },
        everyMs: 1500,
        faster: { potential: 2, everyMs: 1350 },
      },
    ],
    // The text has no times. In two recorded fights, every explosion came 0.81s
    // after a heavy attack, and never within 0.5s of the previous one.
    // https://assets.analytics.moe/runs/run_1793285730303_yqd51zn
    // https://assets.analytics.moe/runs/run_1791770115104_r4uc9j0
    Lucy: [
      {
        row: 'm6_dmg',
        on: {
          hit: ex,
          heavy: true,
          by: 'others',
          with: 'cheerOn',
          mindscape: 6,
        },
        afterMs: 810,
        everyMs: 500,
      },
    ],
    // Icefire is always back before the next Frostbite. In five recorded fights,
    // each of the 11 or 12 Frostbites had one.
    Miyabi: [
      {
        row: 'core_frostburnBreak_dmg',
        on: { anomaly: 'ice' },
        everyMs: 0,
      },
    ],
    // How often depends on marks and Claws that nothing here tracks. These are
    // the median times between two of them in 16 recorded fights.
    Sunna: [
      {
        row: 'catsGaze',
        on: {
          hit: 'any',
          heavy: true,
          by: 'others',
          specialty: ['attack', 'anomaly'],
        },
        since: { hit: 'any' },
        everyMs: 4750,
        stunEveryMs: 2220,
        dealtByTrigger: true,
      },
    ],
    Vivian: [{ row: 'core_prophecy_dmg', while: 'prophecy', everyMs: 550 }],
  }
