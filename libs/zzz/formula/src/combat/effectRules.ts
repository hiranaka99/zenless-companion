import type {
  AttributeKey,
  DiscSetKey,
  SpecialtyKey,
  WengineKey,
} from '@zenless-companion/zzz/consts'
import { contaminatedAttributes } from '../data/common/anomaly'
import type { DamageType } from '../data/util'

/**
 * What a kit does that gear and other effects react to. `kitStates` says when.
 * - `etherVeil`: an Ether Veil, from the member who activates or extends it
 * - `hpLoss`: skills that cost HP
 * - `lowHp`: 50% HP or less, because of those skills
 * - `shield`: a Shield from the member
 * - `backAttacks`: every attack counts as hitting from behind
 * - `refringe`: Remielle's Refringe reaction
 * - `topHat`: Norma's Top Hat Companion just hit an enemy
 * - `missileBay`: Norma's turrets fire missiles
 */
export type KitState =
  | 'etherVeil'
  | 'hpLoss'
  | 'lowHp'
  | 'shield'
  | 'backAttacks'
  | 'refringe'
  | 'topHat'
  | 'missileBay'

/** `assistSkill` is any Assist Attack, also one such as Burnice's Afterburn */
export type HitKind = DamageType | 'assistSkill'

/** What starts an effect. Members are the ones who wear or own it. */
export type EffectTrigger =
  /** Actions of this kind, and attacks that a member launches by themselves */
  (
    | { cast: readonly DamageType[] }
    /** Damage of these kinds. `any` leaves out Attribute Anomalies */
    | {
        hit: readonly HitKind[] | 'any'
        attribute?: AttributeKey | 'own'
        /** Only heavy attacks. Recorded actions know which hits are */
        heavy?: true
      }
    /**
     * Damage of these formula rows of the owner. A name without its number means
     * all hits of the skill. `heavy` is the same as above.
     */
    | { row: readonly string[]; heavy?: true }
    | { anomaly: AttributeKey | 'any' }
    | { stun: true }
    /** Hits of the Bangboo */
    | { bangboo: true }
    /** Energy that one action costs. With `each`, every full amount counts */
    | { energy: number; each?: true }
    | { opening: true }
    /** Becoming the active member, also at the start */
    | { enter: true }
    /** Leaving the field */
    | { leave: true }
    /** Whenever the kit of the member starts this, also if it's still on */
    | { starts: KitState }
  ) & {
    /** Whose event counts. Defaults to the member themselves */
    by?: 'squad' | 'others'
    /** Stacks per trigger, or their average. Fractions add up. Defaults to 1 */
    stacks?: number
    /** Only counts members of these specialties */
    specialty?: readonly SpecialtyKey[]
    /** Only while the enemy suffers this Anomaly, or during a Stun */
    during?: AttributeKey | 'any' | 'stun'
    /** Not while the enemy suffers this Anomaly */
    outside?: AttributeKey
    /** Only while the enemy is Windswept with Contamination of this attribute */
    contaminated?: AttributeKey
    /** Only while this other effect or `KitState` of the owner lasts */
    with?: string
    /** Only while the member isn't active */
    offField?: true
    /** Only events of the active member, whoever that is */
    byActive?: true
    /** From this Mindscape Cinema on */
    mindscape?: number
    /** Replaces the duration of the rule */
    ms?: EffectTime
    /** Only possible with the effect, so it's on from this event itself */
    needsIt?: true
    /** Only restarts the time of a running effect */
    refreshes?: true
  }

/**
 * Milliseconds, or until something happens. `stun` lasts until the enemy
 * recovers from the next Stun, `anomaly` until the present Attribute Anomaly
 * ends, `anomalies` until the enemy suffers none, and `fight` until the end of
 * the rotation.
 */
export type EffectTime = number | 'stun' | 'anomaly' | 'anomalies' | 'fight'

/** Points of a kit that its owner starts the fight with a full amount of */
export type Gauge = {
  full: number
  /** An action gives its points once, or whatever happens again after `everyMs` */
  gains: readonly { on: EffectTrigger; points: number; everyMs?: number }[]
}

export type EffectRule =
  | {
      on: readonly EffectTrigger[]
      ms: EffectTime
      /** Only time on the field counts */
      onField?: true
      /** Most stacks. Defaults to 1 */
      max?: number
      /** Fewer stacks before this Mindscape Cinema */
      before?: { mindscape: number; max: number }
      /**
       * `shared`: a trigger restarts the time of all stacks. This is the default.
       * `separate`: every stack has its own time.
       * `member`: like `separate`, with one stack for each member who triggers it.
       *   What they summon and the Bangboo count as others.
       * `trigger`: the same, with one stack for each of `on`.
       * `decay`: stacks run out one at a time.
       */
      timers?: 'shared' | 'separate' | 'member' | 'trigger' | 'decay'
      /**
       * Only starts at the most stacks, and lasts this long from then on. `ms` is
       * the time of the stacks.
       */
      fullMs?: number
      /** Members only have it for `ms` after a trigger of their own */
      personal?: true
      /** Which choice of a list it switches on. Defaults to the first */
      level?: number
      everyMs?: number
      /** Several hits of one action count once */
      oncePerAction?: true
      /**
       * A trigger during the effect adds time instead of starting it again.
       * Either `ms`, if less than `belowMs` is left, or its whole time, until
       * `capMs` are left.
       */
      extend?: { ms: number; belowMs: number } | { capMs: number }
      /** Adds time to a running effect, up to `times` before it starts again */
      prolong?: { on: EffectTrigger; ms: number; times?: number }
      /** Ends the effect after `uses` of these, 1 by default, and `lingerMs` */
      end?: {
        on: readonly EffectTrigger[]
        lingerMs?: number
        uses?: number
      }
      /** Not stacks per trigger, but one for each of these times that it lasts */
      growEveryMs?: number
      /** Only starts with this full, and uses all of it up */
      gauge?: Gauge
    }
  | {
      /** `etherVeil` means one of any member */
      while:
        | 'offField'
        | KitState
        | { anomaly: AttributeKey | 'any' }
        /**
         * While the enemy is Windswept, from the first hit of one of these
         * attributes on. It switches on this one's place in the list.
         */
        | { contaminatedBy: readonly AttributeKey[] }
      /** Goes on for this long after it, like after returning to the field */
      lingerMs?: number
      lingerEveryMs?: number
    }

/** A rule for an effect that events start */
export type TriggeredRule = Extract<EffectRule, { on: unknown }>

/** An action changes points once, or whatever happens again after `everyMs` */
export type PointChange = {
  on: EffectTrigger
  afterMs?: number
  everyMs?: number
}

/** Points that follow-ups spend */
export type Points = {
  initial: number
  /** Replaces `initial` from this Mindscape on */
  atStart?: { mindscape: number; initial: number }
  max: number
  gains: readonly (PointChange & { points: number })[]
  /** They are lost this long after the latest gain */
  ms?: number
  /** All of them are used up for something else */
  empties?: readonly PointChange[]
  /** Holds other points, which turn into these */
  reserve?: {
    initial: number
    max: number
    gains: readonly (PointChange & { points: number })[]
    /** Up to `points` of them turn, or as many as there is room for */
    turns: readonly (PointChange & { points?: number })[]
    /** One comes back for every `per` points spent */
    refund?: { mindscape: number; per: number }
  }
}

/** One hit of an attack that starts by itself */
export type FollowUpHit = {
  afterMs: number
  /** Another row than that of the follow-up */
  row?: string
  /** The part of its row that it deals. Defaults to 1 */
  share?: number
  heavy?: true
  /** Only while this effect of the owner lasts */
  with?: string
}

/** An attack that starts by itself */
export type FollowUp = {
  /** Formula row of the owner */
  row: string
  /** Shortest time between two of them */
  everyMs: number
  /** Replaces `everyMs` from this Potential level or Mindscape on */
  faster?: ({ potential: number } | { mindscape: number }) & { everyMs: number }
} & (
  | {
      /** The attacks or Anomalies that it answers */
      on: readonly EffectTrigger[]
      /** Rows that it doesn't answer. A name without its number means all */
      except?: readonly string[]
      /** Only once for each action, whoever performs it */
      oncePerAction?: true
      /** Only every nth of them */
      nth?: number
      /** Several in a row, this far apart */
      burst?: { times: number; gapMs: number }
      heavy?: true
      /** What one consists of, if it's more than one hit of its row */
      hits?: readonly FollowUpHit[]
      /** Each one spends a point, and it waits while there is none */
      points?: Points
      /** Counts for its kind of damage, but not as using a skill of that kind */
      notCast?: true
      afterMs?: number
      /** Replaces `everyMs` during a Stun */
      stunEveryMs?: number
      /** Not before one of these happened for the first time */
      since?: readonly EffectTrigger[]
      /** Not for a while after one of these */
      pause?: { on: EffectTrigger; ms: number }
      /** The member who triggers it deals the damage, with their own row */
      dealtByTrigger?: true
    }
  /** Goes on for as long as this effect or state of the owner, or this Anomaly */
  | {
      while: string | { anomaly: AttributeKey }
      /** What one consists of, if it's more than one hit of its row */
      hits?: readonly FollowUpHit[]
      /** Replaces `row` for hits during a Stun */
      stunRow?: string
      /** Its time starts over after these */
      restarts?: readonly EffectTrigger[]
    }
)

export type Rules = Readonly<Record<string, EffectRule>>

export const ex: readonly DamageType[] = ['exSpecial']
export const exChain: readonly DamageType[] = ['exSpecial', 'chain']
export const exUlt: readonly DamageType[] = ['exSpecial', 'ult']
export const exChainUlt: readonly DamageType[] = ['exSpecial', 'chain', 'ult']
export const chainUlt: readonly DamageType[] = ['chain', 'ult']
export const anySpecial: readonly DamageType[] = ['special', 'exSpecial']
/** Assists that answer an attack */
const parries: readonly DamageType[] = ['defensiveAssist', 'evasiveAssist']
export const cast = (
  types: readonly DamageType[],
  ms: number
): TriggeredRule => ({
  on: [{ cast: types }],
  ms,
})
const offField: EffectRule = { while: 'offField' }

/**
 * When the conditions of Drive Disc sets apply. Each rule restates the effect
 * text of the game. effectRules.test.ts checks its numbers against the text.
 * Conditions that are missing here can't be derived from a rotation, for example
 * because they depend on enemy attacks.
 */
export const discRules: Partial<Record<DiscSetKey, Rules>> = {
  AstralVoice: {
    astral: {
      on: [{ cast: ['quickAssist'], by: 'squad' }],
      ms: 15000,
      max: 3,
      personal: true,
    },
  },
  BloodwingNocturne: { launchExSpecialOrChain: cast(exChain, 25000) },
  BranchBladeSong: {
    apply_or_trigger: { on: [{ anomaly: 'ice', by: 'squad' }], ms: 15000 },
  },
  BunnyInWonderland: {
    exSpecial_assist: {
      on: [{ cast: ex }, { cast: parries, by: 'squad' }],
      ms: 25000,
      max: 3,
      timers: 'decay',
    },
  },
  ChaosJazz: {
    while_off_field: { while: 'offField', lingerMs: 5000, lingerEveryMs: 7500 },
  },
  ChaoticMetal: {
    trigger_corruption: {
      on: [{ hit: ['anomaly'], attribute: 'ether', by: 'squad' }],
      ms: 8000,
      max: 6,
    },
  },
  DawnsBloom: { exSpecial_ult_used: cast(exUlt, 25000) },
  FangedMetal: {
    inflict_assault: { on: [{ anomaly: 'physical', by: 'squad' }], ms: 12000 },
  },
  FeatheredFate: { entersOrActive: { on: [{ enter: true }], ms: 15000 } },
  FreedomBlues: { exSpecialHit: { on: [{ hit: ex }], ms: 8000 } },
  HormonePunk: {
    entering_combat: { on: [{ enter: true }], ms: 10000, everyMs: 20000 },
  },
  InfernoMetal: {
    hitting_burning_enemy: { on: [{ hit: 'any', during: 'fire' }], ms: 8000 },
  },
  KingOfTheSummit: { launchExSpecialOrChain: cast(exChain, 15000) },
  MoonlightLullaby: { exSpecial_ult_used: cast(exUlt, 25000) },
  NotesFromTheChained: {
    triggersAbloom: { on: [{ hit: ['abloom'] }], ms: 30000 },
    triggersFreeze: { on: [{ anomaly: 'ice' }], ms: 30000 },
  },
  PhaethonsMelody: {
    squad_use_ex: { on: [{ cast: ex, by: 'squad' }], ms: 8000 },
    not_char_use_ex: { on: [{ cast: ex, by: 'others' }], ms: 8000 },
  },
  PolarMetal: {
    freeze_shatter: { on: [{ anomaly: 'ice', by: 'squad' }], ms: 12000 },
  },
  ProtoPunk: {
    def_assist_or_evasive_assist: {
      on: [{ cast: parries, by: 'squad' }],
      ms: 10000,
    },
  },
  PufferElectro: { launching_ult: cast(['ult'], 12000) },
  ShadowHarmony: {
    stacks: {
      on: [{ hit: ['aftershock', 'dash'], attribute: 'own' }],
      ms: 15000,
      max: 3,
      oncePerAction: true,
    },
  },
  ShiningAria: { enemyHit: { on: [{ hit: ['basic'] }], ms: 8000 } },
  SwingJazz: { chain_or_ult: cast(chainUlt, 12000) },
  TheSkyAblaze: { exSpecialUltUsed: cast(exUlt, 30000) },
  ThunderMetal: { enemy_shocked: { while: { anomaly: 'electric' } } },
  WhiteWaterBallad: {
    activateExtendVeil: { on: [{ starts: 'etherVeil' }], ms: 30000 },
    inEtherVeil: { while: 'etherVeil', lingerMs: 15000 },
  },
  // Assumes that one of the hits is critical.
  WoodpeckerElectro: {
    crit_basic_dodge_ex: {
      on: [
        { hit: ['basic'] },
        { hit: ['dodgeCounter'] },
        { hit: ['exSpecial'] },
      ],
      ms: 6000,
      max: 3,
      timers: 'trigger',
    },
  },
  WutheringSalon: {
    exSpecialUsed: { on: [{ cast: ex }], ms: 40000, max: 2 },
    windsweptTriggered: { on: [{ anomaly: 'wind' }], ms: 40000 },
  },
  YunkuiTales: {
    uponLaunchExSpecialChainOrUlt: {
      on: [{ cast: exChainUlt }],
      ms: 15000,
      max: 3,
    },
  },
}

const roaringRide: EffectRule = {
  on: [{ hit: ex, stacks: 1 / 3 }],
  ms: 5000,
  everyMs: 300,
}

/** The same for W-Engines */
export const wengineRules: Partial<Record<WengineKey, Rules>> = {
  AngelInTheShell: {
    enemyAnomaly: { while: { anomaly: 'any' } },
    onFieldOrSpecialUsed: {
      on: [{ enter: true }, { cast: anySpecial }],
      ms: 15000,
      end: { on: [{ leave: true }] },
    },
  },
  BashfulDemon: { launch_ex_attack: { on: [{ cast: ex }], ms: 12000, max: 4 } },
  BellicoseBlaze: {
    fire_aftershocks: {
      on: [{ hit: ['aftershock'], attribute: 'fire' }],
      ms: 8000,
      max: 2,
      everyMs: 3000,
    },
  },
  BlazingLaurel: {
    quickOrPerfectAssistUsed: cast(['quickAssist', ...parries], 8000),
    wilt: { on: [{ hit: ['basic'] }], ms: 30000, max: 20 },
  },
  BoisterousEchoes: { enemyAnomaly: { while: { anomaly: 'any' } } },
  BoxCutter: {
    launchedAftershock: { on: [{ hit: ['aftershock'] }], ms: 10000 },
  },
  BunnyBand: { wearerShielded: { while: 'shield' } },
  CandlelitScheme: { exSpecialUsed: cast(ex, 40000) },
  CattyLuck: { exSpecialUsed: cast(ex, 40000) },
  CauldronOfClarity: {
    exSpecialActivated: {
      on: [{ cast: ex }],
      ms: 20000,
      max: 3,
      everyMs: 500,
    },
  },
  ChiefSidekick: {
    fireExSpecialUsed: {
      on: [{ hit: ex, attribute: 'fire' }],
      ms: 30000,
      max: 2,
      oncePerAction: true,
    },
    offField,
  },
  CinderCobalt: {
    enteringCombatOrSwitchingIn: {
      on: [{ enter: true }],
      ms: 10000,
      everyMs: 20000,
    },
  },
  CloudcleaveRadiance: {
    activatesEtherVeil: { on: [{ starts: 'etherVeil' }], ms: 40000 },
  },
  CordisGermina: {
    basic_exSpecial_used: {
      on: [{ hit: ['basic', 'exSpecial'] }],
      ms: 40000,
      max: 2,
      timers: 'separate',
      oncePerAction: true,
    },
  },
  CrimsonMoonCasket: {
    windExSpecialUsed: { on: [{ hit: ex, attribute: 'wind' }], ms: 50000 },
  },
  CrimsonThirst: {
    exSpecialMaim: { on: [{ cast: ex }, { hit: ['maim'] }], ms: 40000 },
  },
  DeepSeaVisitor: {
    basicHit: { on: [{ hit: ['basic'] }], ms: 8000 },
    iceDashAtkHit: { on: [{ hit: ['dash'], attribute: 'ice' }], ms: 15000 },
  },
  DemaraBatteryMarkII: {
    dodgeCounterOrAssistHit: {
      on: [{ hit: ['dodgeCounter', 'assistSkill'] }],
      ms: 8000,
    },
  },
  DragonfireMirage: {
    exSpecialOrEnterCombat: {
      on: [{ opening: true }, { cast: ex }],
      ms: 25000,
    },
  },
  DreamlitHearth: {
    etherVeilActive: { on: [{ starts: 'etherVeil' }], ms: 45000 },
  },
  DrillRigRedAxis: {
    exSpecialOrChainUsed: {
      on: [{ cast: exChain }],
      ms: 10000,
      everyMs: 15000,
    },
  },
  ElectroLipGloss: { anomalyOnEnemy: { while: { anomaly: 'any' } } },
  ElegantVanity: {
    consumed25Energy: { on: [{ energy: 25 }], ms: 20000, max: 2 },
  },
  FlamemakerShaker: {
    exSpecialAssistHits: {
      on: [{ hit: ['exSpecial', 'assistSkill'] }],
      ms: 6000,
      max: 10,
      everyMs: 300,
    },
    offField,
  },
  FlightOfFancy: {
    etherDmg: {
      on: [{ hit: 'any', attribute: 'ether' }],
      ms: 5000,
      max: 6,
      everyMs: 500,
    },
  },
  FrostfallSickle: {
    specialUsed: { on: [{ cast: anySpecial }], ms: 40000, max: 2 },
  },
  FusionCompiler: {
    specialUsed: {
      on: [{ cast: anySpecial }],
      ms: 8000,
      max: 3,
      timers: 'separate',
    },
  },
  GrillOWisp: { hpDecreased: { on: [{ starts: 'hpLoss' }], ms: 5000 } },
  HailstormShrine: {
    exSpecialOrAnomaly: {
      on: [{ cast: ex }, { anomaly: 'any', by: 'squad' }],
      ms: 15000,
      max: 2,
      timers: 'separate',
    },
  },
  HalfSugarBunny: {
    activateExtendEtherVeil: { on: [{ starts: 'etherVeil' }], ms: 60000 },
  },
  HeartstringNocturne: {
    heartstring: {
      on: [{ opening: true }, { cast: chainUlt }],
      ms: 30000,
      max: 2,
    },
  },
  HellfireGears: {
    exSpecialUsed: {
      on: [{ cast: ex }],
      ms: 10000,
      max: 2,
      timers: 'separate',
    },
    offField,
  },
  Housekeeper: {
    exSpecialHits: { on: [{ hit: ex }], ms: 1000, max: 15 },
    offField,
  },
  IceJadeTeapot: {
    teariffic: {
      on: [{ hit: ['basic'] }],
      ms: 8000,
      max: 30,
      timers: 'separate',
    },
  },
  IncarceratingGrip: { basicHits: { on: [{ hit: ['basic'] }], ms: 16000 } },
  IridescentStarsong: {
    aftershock: { on: [{ hit: ['aftershock'] }], ms: 20000, max: 2 },
    shieldGranted: {
      on: [{ starts: 'shield' }],
      ms: 20000,
      extend: { capMs: 30000 },
    },
  },
  JoyauDore: {
    windExSpecialUsed: {
      on: [{ hit: ex, attribute: 'wind' }],
      ms: 40000,
      max: 2,
      oncePerAction: true,
    },
  },
  KaboomTheCannon: {
    allyHitsEnemy: {
      on: [{ hit: 'any', by: 'squad' }, { bangboo: true }],
      ms: 8000,
      max: 4,
      timers: 'member',
    },
  },
  KnightsExtolment: {
    battleEdge: {
      on: [
        { hit: ['basic'], heavy: true },
        { hit: ['exSpecial'], heavy: true },
      ],
      ms: 25000,
      max: 2,
      timers: 'trigger',
    },
  },
  KrakensCradle: {
    hpBelow50: { while: 'lowHp' },
    hpDecreased: {
      on: [{ starts: 'hpLoss' }],
      ms: 25000,
      max: 3,
      timers: 'separate',
      everyMs: 500,
    },
  },
  LunarDecrescent: { chainOrUltUsed: cast(chainUlt, 6000) },
  LunarSemiluna: { exSpecialUsed: cast(ex, 10000) },
  MagneticStormAlpha: {
    anomalyBuildupIncreased: {
      on: [{ hit: 'any' }],
      ms: 10000,
      everyMs: 20000,
    },
  },
  MagneticStormBravo: {
    anomalyBuildupIncreased: {
      on: [{ hit: 'any' }],
      ms: 10000,
      everyMs: 20000,
    },
  },
  MarcatoDesire: {
    exSpecialOrChainHitsEnemy: { on: [{ hit: exChain }], ms: 8000 },
    attributeAnomalyInflicted: { while: { anomaly: 'any' } },
  },
  Metanukimorphosis: {
    aftershock: { on: [{ hit: ['aftershock'] }], ms: 40000 },
    physical_exSpecial_ult: {
      on: [{ hit: exUlt, attribute: 'physical' }],
      ms: 40000,
    },
  },
  MyriadEclipse: {
    deathSentence: { on: [{ hit: exChainUlt, attribute: 'ice' }], ms: 3000 },
  },
  NeonFantasies: {
    ether_exSpecial_basic: {
      on: [{ hit: ['basic', 'exSpecial'], attribute: 'ether' }],
      ms: 40000,
      max: 2,
      oncePerAction: true,
    },
  },
  OdeOfResurrectedWings: {
    refringeTriggered: { on: [{ starts: 'refringe' }], ms: 30000 },
  },
  // Assumes that one of the ticks is critical.
  PlumeOfRebirth: {
    anomalyCrit: { on: [{ hit: ['anomaly'], by: 'squad' }], ms: 20000 },
  },
  PracticedPerfection: {
    stacks: {
      on: [{ opening: true, stacks: 2 }, { anomaly: 'physical' }],
      ms: 20000,
      max: 2,
    },
  },
  PuzzleSphere: { launchingExSpecial: cast(ex, 12000) },
  QingmingBirdcage: {
    qingmingCompanionStacks: {
      on: [{ opening: true, stacks: 2 }, { cast: ex }],
      ms: 15000,
      max: 2,
    },
  },
  RadiowaveJourney: {
    launchingChainOrUlt: {
      on: [{ cast: chainUlt }],
      ms: 12000,
      max: 3,
      timers: 'separate',
    },
  },
  RainforestGourmet: {
    energyConsumed: {
      on: [{ energy: 10, each: true }],
      ms: 10000,
      max: 10,
      timers: 'separate',
    },
  },
  RequiemAraneae: {
    electricExSpecialUsed: {
      on: [{ hit: ex, attribute: 'electric' }],
      ms: 30000,
      max: 3,
      timers: 'separate',
      oncePerAction: true,
    },
  },
  ReverbMarkI: {
    exSpecialUsed: { on: [{ cast: ex }], ms: 10000, everyMs: 20000 },
  },
  ReverbMarkII: {
    exSpecialOrChainUsed: {
      on: [{ cast: exChain }],
      ms: 10000,
      everyMs: 20000,
    },
  },
  ReverbMarkIII: {
    chainOrUltUsed: { on: [{ cast: chainUlt }], ms: 10000, everyMs: 20000 },
  },
  RoaringFurnace: {
    chainOrUlt: {
      on: [{ hit: chainUlt, attribute: 'fire' }],
      ms: 30000,
      max: 2,
      timers: 'separate',
      oncePerAction: true,
    },
  },
  // Each hit starts one of three effects at random. On average, that is every
  // third hit for each.
  RoaringRide: {
    atk_: roaringRide,
    anomProf: roaringRide,
    anomBuildup_: roaringRide,
  },
  // While off-field, the time doesn't run.
  SerpentineSeeker: {
    energyConsumed: {
      on: [
        { opening: true, ms: 10000 },
        { energy: 20, each: true },
      ],
      ms: 3000,
      onField: true,
      extend: { capMs: 30000 },
    },
  },
  SeveredInnocence: {
    basicSpecialAftershockHit: {
      on: [{ hit: ['basic', 'special', 'aftershock'] }],
      ms: 30000,
      max: 3,
      timers: 'separate',
      oncePerAction: true,
    },
  },
  SharpenedStinger: {
    predatoryInstinct: {
      on: [
        { opening: true, stacks: 3 },
        // They follow a Perfect Dodge.
        { cast: ['dodgeCounter'], stacks: 3 },
        { cast: ['dash'] },
      ],
      ms: 10000,
      max: 3,
      everyMs: 500,
    },
  },
  SolExuvia: {
    eclipse: { on: [{ opening: true }, { cast: ['ult'] }], ms: 45000 },
  },
  SpectralGaze: {
    hit_aftershock_electric: {
      on: [{ hit: ['aftershock'], attribute: 'electric' }],
      ms: 5000,
    },
    spiritLock: {
      on: [{ hit: ['aftershock'], attribute: 'electric', offField: true }],
      ms: 12000,
      max: 3,
      timers: 'separate',
      oncePerAction: true,
    },
  },
  StarlightEngine: {
    dodgecounter_quickassist: cast(['dodgeCounter', 'quickAssist'], 12000),
  },
  StarlightRiderFaceplate: {
    specialUsed: { on: [{ cast: ['special'] }], ms: 30000, max: 2 },
  },
  SteelCushion: { hit_behind: { while: 'backAttacks' } },
  TheBrimstone: {
    hit_basic_dash_dodge: {
      on: [{ hit: ['basic', 'dash', 'dodgeCounter'] }],
      ms: 8000,
      max: 8,
      timers: 'separate',
      everyMs: 500,
    },
  },
  TheRestrained: {
    dmg_daze_: {
      on: [{ hit: 'any' }],
      ms: 8000,
      max: 5,
      timers: 'separate',
      oncePerAction: true,
    },
  },
  TheSimmeringPot: { assistFollowUp: cast(['assistFollowUp'], 30000) },
  TheVault: {
    ether_hit: { on: [{ hit: exChainUlt, attribute: 'ether' }], ms: 2000 },
  },
  Thoughtbop: {
    offField,
    physExSpecialUsed: {
      on: [{ hit: ex, attribute: 'physical' }],
      ms: 40000,
      max: 2,
      oncePerAction: true,
    },
  },
  Timeweaver: {
    hit_anomaly: { on: [{ hit: anySpecial, during: 'any' }], ms: 15000 },
  },
  VortexHatchet: {
    entering: { on: [{ enter: true }], ms: 10000, everyMs: 20000 },
  },
  WeepingCradle: {
    attack: { on: [{ hit: 'any' }], ms: 3000 },
    stacks: { on: [{ hit: 'any' }], ms: 3000, max: 6, growEveryMs: 500 },
    offField,
  },
  WeepingGemini: {
    anomaly_stack: {
      on: [{ anomaly: 'any', by: 'squad' }],
      ms: 'stun',
      max: 4,
    },
  },
  WrathfulVajra: {
    exSpecialAssistLaunched: {
      on: [{ cast: ex }],
      ms: 20000,
      max: 2,
      timers: 'separate',
    },
  },
  YesterdayCalls: {
    offField,
    physExSpecialUsed: {
      on: [{ hit: ex, attribute: 'physical' }],
      ms: 10000,
      max: 3,
      oncePerAction: true,
    },
    stacksReached: {
      on: [{ hit: ex, attribute: 'physical' }],
      ms: 10000,
      max: 3,
      oncePerAction: true,
      fullMs: 40000,
    },
  },
  ZanshinHerbCase: {
    apply_anom_stun: {
      on: [{ anomaly: 'any', by: 'squad' }, { stun: true }],
      ms: 15000,
    },
  },
}

/**
 * What an Anomaly does to the enemy for as long as it lasts, for squads with a
 * member of its attribute. "While in the Windswept state, the direct Wind DMG
 * they receive is increased" (HakushinData noun.json 3000011). The first hit of
 * another attribute extends that to its own (3000010).
 */
export const enemyRules: readonly {
  condition: string
  attribute: AttributeKey
  rule: EffectRule
}[] = [
  {
    condition: 'windswept',
    attribute: 'wind',
    rule: { while: { anomaly: 'wind' } },
  },
  {
    condition: 'contaminatedAttribute',
    attribute: 'wind',
    rule: { while: { contaminatedBy: contaminatedAttributes } },
  },
  {
    condition: 'frostbite',
    attribute: 'ice',
    rule: { while: { anomaly: 'ice' } },
  },
]
