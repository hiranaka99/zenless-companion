import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import type { Gauge } from './reactions'
import type { CombatResource } from './replay'

/**
 * What kits add to the usual costs: their own resources, extra Decibels, and
 * Chain Attacks or Ultimates that they open for the next member.
 *
 * Amounts and conditions come from the skill texts of version 3.4 in
 * https://github.com/genshin-optimizer/zzz-hakushin-data/tree/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/character
 * Names of actions are those in recorded fights.
 */
export type KitMember = { key: CharacterKey; mindscape?: number }

/** What the next member can enter with */
export type KitOpening = {
  /** Actions that open it, if they are the last before the switch */
  actions: readonly string[]
  /** Only against a Stunned enemy */
  stunned?: true
  /** The kit resource that it takes, from `needs` on */
  resource: string
  needs: number
  costs: number
  /** An Ultimate without its cost, or a Chain Attack */
  gives: 'ult' | 'chain'
}

export type KitState = {
  after: string
  ms: number
  /** It also ends when one of its actions leaves less than this */
  least?: Readonly<Record<string, number>>
}

export type KitSpending = {
  by: readonly CharacterKey[]
  spent: 'energy' | 'adrenaline'
  resource: string
  each: number
}

/** What a member's kit gets when the squad does something to the enemy */
export type KitReward = {
  /** Any Anomaly, one of an attribute, or what follows from them */
  for: readonly ('anomaly' | 'disorder' | 'vortex' | 'abloom' | Gauge)[]
  resource: string
  amount: number
  /** Only if the member caused it */
  own?: true
  /** Shortest time between two of them */
  everyMs?: number
}

export type KitResources = {
  resources: Omit<CombatResource, 'owner'>[]
  /** By action */
  costs: Readonly<Record<string, Readonly<Record<string, number>>>>
  /** By action */
  gains: Readonly<Record<string, Readonly<Record<string, number>>>>
  /** What an action takes to start without spending it, by action */
  needs: Readonly<Record<string, Readonly<Record<string, number>>>>
  /** Actions that only exist for a while after another one, by action */
  during: Readonly<Record<string, KitState>>
  openings: readonly KitOpening[]
  /** What it gets for each point that a member spends */
  spending: readonly KitSpending[]
  rewards: readonly KitReward[]
  /** On top of what every member has */
  decibels: { initial: number; cap: number; perSecond: number }
}

type Kit = Partial<
  Omit<KitResources, 'decibels'> & {
    decibels: Partial<KitResources['decibels']>
  }
>

/** An action that another one unlocks, once per use */
const unlocks = (action: string, unlocked: string): Kit => ({
  resources: [{ key: unlocked, initial: 0, cap: 1 }],
  gains: { [action]: { [unlocked]: 1 } },
  costs: { [unlocked]: { [unlocked]: 1 } },
})

type Kits = Partial<
  Record<CharacterKey, (mindscape: number, squad: readonly KitMember[]) => Kit>
>

/** The same amounts for several actions */
const each = (actions: readonly string[], amounts: Record<string, number>) =>
  Object.fromEntries(actions.map((action) => [action, amounts]))

const startsWith =
  (from: number, initial: number) =>
  (mindscape: number): Kit =>
    mindscape >= from ? { decibels: { initial } } : {}

const kits: Kits = {
  // What hits give is the average of recorded fights.
  Alice: (mindscape) => ({
    ...startsWith(2, 1000)(mindscape),
    resources: [{ key: 'bladeEtiquette', initial: 300, cap: 300 }],
    rewards: [
      { for: ['disorder'], resource: 'bladeEtiquette', amount: 30 },
      { for: ['physical'], resource: 'bladeEtiquette', amount: 10, own: true },
    ],
    gains: {
      BasicAttackCelestialOverture1stHit: { bladeEtiquette: 3.5 },
      BasicAttackCelestialOverture2ndHit: { bladeEtiquette: 5.6 },
      BasicAttackCelestialOverture3rdHit: { bladeEtiquette: 14.7 },
      BasicAttackCelestialOverture4thHit: { bladeEtiquette: 9.8 },
      BasicAttackCelestialOverture5thHit: { bladeEtiquette: 20.8 },
      BasicAttackCelestialOverture5thHitEnhanced: { bladeEtiquette: 30.4 },
      EXSpecialAttackAuroraThrustNorthernCross: { bladeEtiquette: 100.4 },
      EXSpecialAttackAuroraThrustSouthernCross: { bladeEtiquette: 106.4 },
      ChainAttackStarfallIntermission: { bladeEtiquette: 40.6 },
      UltimateStarfallFinale: { bladeEtiquette: 200 },
      QuickAssistIntertwinedStab: { bladeEtiquette: 8.9 },
      DodgeCounterCeremonyOfSwordlight: { bladeEtiquette: 28.4 },
      AssistFollowUpCrossRiposte: { bladeEtiquette: 72.7 },
    },
    costs: {
      BasicAttackStarshineWaltzOneStagedChargedAttack: { bladeEtiquette: 100 },
      BasicAttackStarshineWaltzTwoStagedChargedAttack: { bladeEtiquette: 200 },
      BasicAttackStarshineWaltzThreeStagedChargedAttack: {
        bladeEtiquette: 300,
      },
    },
  }),
  // Each hit of Burst Mode drains Energy, until none is left. The amounts are
  // `SpConsume` in the same files, and recorded ones agree.
  Anton: () => {
    const after = 'EXSpecialAttackSmashTheHorizonBro'
    const costs = {
      BasicAttackEnthusiasticDrillsBurstMode1stHit: { energy: 9.6666 },
      BasicAttackEnthusiasticDrillsBurstMode2ndHit: { energy: 18.6 },
      BasicAttackEnthusiasticDrillsBurstMode3rdHit: { energy: 18.3366 },
      DodgeCounterOverloadDrillBurstMode: { energy: 23.0033 },
      QuickAssistProtectiveDrillBurstMode: { energy: 23.0033 },
    }
    const least = { energy: 9.6666 }
    const burst = { after, ms: Number.POSITIVE_INFINITY, least }
    return {
      needs: { [after]: { energy: 40 } },
      costs,
      during: Object.fromEntries(
        Object.keys(costs).map((name) => [name, burst])
      ),
    }
  },
  Aria: (mindscape, squad) => {
    const charged = { fandomPower: 2 }
    // A stack of All-Out Cheering charges as much as 2 Fandom Power.
    const cheering = 3 * 2
    const veil = has(squad, 'Aria', ['stun', 'support', 'anomaly']) ? 4 : 0
    return {
      ...startsWith(6, 1200)(mindscape),
      // The texts name no limit.
      resources: [{ key: 'fandomPower', initial: 0, cap: 100 }],
      gains: {
        BasicAttackSweetMelody4thHit: { fandomPower: 1 },
        EXSpecialAttackFallIntoDelusion: { fandomPower: 3 },
        ChainAttackDreamCollab: { fandomPower: 4 },
        Ultimate100Energy: { fandomPower: cheering + veil },
      },
      costs: {
        BasicAttackPerfectPitchChargeLevelThreeAttack: charged,
        BasicAttackPerfectPitchEnhancedChargeAttack: charged,
      },
      // Moment of Delusion
      during: {
        BasicAttackPerfectPitchEnhancedChargeAttack: {
          after: 'Ultimate100Energy',
          ms: mindscape >= 6 ? Number.POSITIVE_INFINITY : 15000,
        },
      },
    }
  },
  // The texts have costs per second. These are averages of recorded fights.
  Burnice: () => ({
    costs: {
      EXSpecialAttackIntenseHeatStirringMethodContinuousSpray: { energy: 2.8 },
      EXSpecialAttackIntenseHeatStirringMethodDoubleShotContinuousSpray: {
        energy: 10.6,
      },
    },
  }),
  AstraYao: startsWith(1, 1000),
  // Every Venom becomes one Corrode Bone, either when it is used or when there
  // is no room for it. So Venom pays for them here, without a limit. In 15
  // recorded fights, there were as many as the Venom in the texts, within 15%.
  Cissia: (mindscape) => {
    const three = { venom: 3 }
    return {
      resources: [{ key: 'venom', initial: mindscape >= 1 ? 6 : 3, cap: 100 }],
      gains: {
        BasicAttackTongueFlick4thHit: { venom: 2 },
        EXSpecialAttackVenomousBite: three,
        // It nearly always hits a Stunned enemy.
        ChainAttackGangOperation: mindscape >= 2 ? { venom: 6 } : three,
        UltimateOphidiophobia: three,
      },
      // As many as the recorded actions have on average
      costs: {
        BasicAttackCorrodeBone: { venom: 5.2 },
        BasicAttackSerpentsKiss: { venom: 0.7 },
      },
    }
  },
  // The explosion ends a slash.
  Corin: () => ({
    resources: [{ key: 'explosion', initial: 0, cap: 1 }],
    gains: each(
      [
        'EXSpecialAttackSkirtAlertSpinningSlash',
        'EXSpecialAttackSkirtAlertExtendedSlashMaximum',
      ],
      { explosion: 1 }
    ),
    costs: { EXSpecialAttackSkirtAlertExplosion: { explosion: 1 } },
  }),
  Dialyn: (mindscape) => {
    const more = mindscape >= 1 ? 1.16 : 1
    const review = { positiveReviews: 7.5 * more }
    return {
      resources: [
        {
          key: 'positiveReviews',
          initial: 60,
          cap: 120,
          perSecond: 0.6 * more,
        },
      ],
      gains: {
        EXSpecialAttackRock: review,
        EXSpecialAttackScissors: review,
        EXSpecialAttackPaper: review,
      },
      openings: [
        {
          actions: [
            'ChainAttackWelcomeMat',
            'EXSpecialAttackGetLost',
            'QuickAssistForwardCall',
          ],
          stunned: true,
          resource: 'positiveReviews',
          needs: 90,
          costs: 60,
          gives: 'ult',
        },
      ],
    }
  },
  Ellen: (mindscape) => {
    const [swift, charged] = mindscape >= 1 ? [3, 6] : [1, 3]
    const oneCharge = { flashFreeze: 1 }
    // These follow the attack before them.
    const wave = 'BasicAttackGlacialBladeWave'
    const trimming = 'BasicAttackFlashFreezeTrimming'
    const blades = {
      BasicAttackIcyBladeToSmallMediumLargeEnemies: 'icyBlade',
      BasicAttackIcyBladeToMediumLargeEnemies: 'icyBladeToMediumLarge',
    }
    const blade = Object.fromEntries(
      Object.values(blades).map((key) => [key, 1])
    )
    // With Mindscape 4, every Frozen or Stunned enemy fills up the charges.
    const costs: Kit['costs'] =
      mindscape >= 4
        ? {}
        : {
            [`${wave}1stHit`]: { flashFreeze: 2 },
            [`${trimming}1stHit`]: oneCharge,
            [`${trimming}2ndHit`]: oneCharge,
            [`${trimming}3rdHit`]: oneCharge,
            DashAttackColdSnap: oneCharge,
          }
    return {
      resources: [
        { key: 'flashFreeze', initial: 0, cap: 6 },
        { key: 'secondWave', initial: 0, cap: 1 },
        ...Object.values(blades).map((key) => ({ key, initial: 0, cap: 1 })),
      ],
      gains: {
        DashAttackArcticAmbushSwiftScissors: { flashFreeze: swift },
        DashAttackArcticAmbushChargedScissors: { flashFreeze: charged },
        EXSpecialAttackTailSwipe: oneCharge,
        EXSpecialAttackSharknami: { ...oneCharge, ...blade },
        [`${wave}1stHit`]: { secondWave: 1 },
        [`${trimming}3rdHit`]: blade,
        AssistFollowUpSharkCruiser: blade,
      },
      costs: {
        ...costs,
        [`${wave}2ndHit`]: { secondWave: 1 },
        ...Object.fromEntries(
          Object.entries(blades).map(([name, key]) => [name, { [key]: 1 }])
        ),
      },
    }
  },
  Evelyn: startsWith(1, 1500),
  Harumasa: (mindscape, squad) => {
    const slashes = ['1st', '2nd', '3rd'].map(
      (n) => `DashAttackHitenNoTsuruSlash${n}Hit`
    )
    const six = { electroQuiver: 6 }
    const cap = mindscape >= 1 ? 14 : 8
    return {
      resources: [
        // Recordings start with six.
        { key: 'electroQuiver', initial: 6, cap: 6 },
        { key: 'electroPrison', initial: 0, cap },
      ],
      gains: {
        // 2, or 6 after a Chain Attack. This is the average of recordings.
        BasicAttackCloudPiercer5thHit: { electroQuiver: 3.6 },
        EXSpecialAttackNowhereToRun: six,
        ChainAttackKaiHanare: six,
        BasicAttackHaOtoNoYa: {
          electroPrison: mindscape >= 1 ? 8 : 5,
          electroQuiver: 1.5,
        },
        ...(has(squad, 'Harumasa', ['stun', 'anomaly']) && {
          BasicAttackFallingFeather: { electroPrison: 2 },
        }),
        ...(mindscape >= 4 && {
          UltimateZanshin: { electroPrison: cap },
          ...each(slashes, { decibels: 30 }),
        }),
      },
      rewards: [
        {
          for: ['anomaly'],
          resource: 'electroQuiver',
          amount: 6,
          everyMs: 12000,
        },
      ],
      costs: {
        // Averages as well. One in six is the second part of an EX Special
        // Attack, which costs 60 Energy and brings new Electro Quivers.
        BasicAttackHaOtoNoYa: { electroQuiver: 5, energy: 10 },
        ...each(slashes, { electroPrison: 2 }),
      },
    }
  },
  // Also an average of recorded fights
  Nicole: () => ({
    costs: {
      EXSpecialAttackStuffedSugarcoatedBulletChargedAttack: { energy: 5.2 },
    },
  }),
  // The Top Hat Companion collects Preheated Chamber while Norma is away.
  Norma: () => ({
    resources: [
      { key: 'preheatedChamber', initial: 60, cap: 100, perSecond: 1.5 },
    ],
    gains: {
      EXSpecialAttackEnNahBarrageShot: { preheatedChamber: 16 },
      UltimateDoctrineOfSuperiorFirepower: { preheatedChamber: 30 },
    },
    openings: [
      {
        actions: ['BasicAttackHatTrick'],
        resource: 'preheatedChamber',
        needs: 80,
        costs: 80,
        gives: 'chain',
      },
    ],
  }),
  // Two points of Trial by Cold and up to 100 Corrosive Chill for the next ones,
  // as a single resource. Merciless Judgment takes 50, but only a part of the
  // recorded finishers include it, so they cost that part. What hits give is the
  // usual amount of recorded fights.
  Promeia: (mindscape) => ({
    resources: [{ key: 'corrosiveChill', initial: 100, cap: 200 }],
    rewards: [
      {
        for: ['ice', 'disorder', 'vortex'],
        resource: 'corrosiveChill',
        amount: 5,
      },
      { for: ['abloom'], resource: 'corrosiveChill', amount: 15 },
      ...(mindscape >= 4
        ? [
            {
              for: ['abloom'] as const,
              resource: 'corrosiveChill',
              amount: 5,
              own: true as const,
              everyMs: 500,
            },
          ]
        : []),
    ],
    gains: {
      BasicAttackSweepingEdge1stHit: { corrosiveChill: 1.8 },
      BasicAttackSweepingEdge2ndHit: { corrosiveChill: 2.5 },
      BasicAttackSweepingEdge3rdHit: { corrosiveChill: 2.8 },
      BasicAttackSweepingEdge4thHit: { corrosiveChill: 7 },
      BasicAttackSweepingEdge5thHit: { corrosiveChill: 5.8 },
      BasicAttackSweepingEdgeCloakSlashDMGPerSecond: { corrosiveChill: 2.3 },
      EXSpecialAttackExecutionGlacialDeathBladeThrowTotal: {
        corrosiveChill: 2.8,
      },
      SpecialAttackExecutionDescendingFrost: { corrosiveChill: 4.5 },
      SpecialAttackExecutionLayeredFrost: { corrosiveChill: 9.4 },
      DodgeCounterSoaringBat: { corrosiveChill: 14.9 },
      QuickAssistAmbushingStrike: { corrosiveChill: 8.1 },
      ChainAttackHangingJudgment: { corrosiveChill: 4.8 },
      UltimateGlaciatingImpalement: {
        corrosiveChill: 4.5 + (mindscape >= 1 ? 50 : 0),
      },
    },
    costs: {
      BasicAttackSweepingEdge5thHit: { corrosiveChill: 0.82 * 50 },
      SpecialAttackExecutionDescendingFrost: { corrosiveChill: 50 },
      SpecialAttackExecutionLayeredFrost: { corrosiveChill: 0.59 * 50 },
    },
  }),
  Pyrois: (mindscape, squad) => ({
    decibels: {
      initial: mindscape >= 1 ? 1000 : 0,
      cap: mindscape >= 2 ? 1000 : 0,
    },
    gains: {
      ...(has(squad, 'Pyrois', ['stun', 'support']) && {
        ChainAttackCeremonialMarch: { decibels: 300 },
      }),
      ...(mindscape >= 2 && { UltimateTriumphantReturn: { decibels: 1500 } }),
    },
  }),
  Remielle: (mindscape) =>
    mindscape >= 1
      ? { gains: { AssistFlowerFeatherDance: { decibels: 200 } } }
      : {},
  Robin: (_, squad) =>
    has(squad, 'Robin', ['armorer', 'stun'])
      ? { decibels: { initial: 3000 } }
      : {},
  // What hits give is the usual amount of recorded fights.
  Seed: (mindscape, squad) => {
    const [needs, cost] = mindscape >= 1 ? [100, 50] : [120, 60]
    const first = 'BasicAttackFallingPetalsDownfallFirstForm'
    const second = 'BasicAttackFallingPetalsDownfallSecondForm'
    const follows = unlocks(first, second)
    // The one with the highest ATK, but squads rarely have two.
    const vanguard = squad.find(
      ({ key }) =>
        key !== 'Seed' && getCharacterMeta(key).specialty === 'attack'
    )
    return {
      resources: [
        {
          key: 'steelCharge',
          initial: mindscape >= 1 ? 100 : 60,
          cap: 150,
        },
        ...follows.resources!,
      ],
      needs: { [first]: { steelCharge: needs } },
      costs: {
        [first]: { steelCharge: cost },
        [second]: { steelCharge: cost, ...follows.costs![second] },
      },
      gains: {
        ...follows.gains,
        BasicAttackChrysanthemumWheelDance1stHit: { steelCharge: 2.9 },
        BasicAttackChrysanthemumWheelDance2ndHit: { steelCharge: 8.3 },
        // It often includes the 4th hit.
        BasicAttackChrysanthemumWheelDance3rdHit: { steelCharge: 8.8 },
        DashAttackMagneticWheelDance: { steelCharge: 3.2 },
        DodgeCounterBlossomBurst: { steelCharge: 24.5 },
        QuickAssistBarrageOfRainingFlowers: { steelCharge: 7.7 },
        AssistFollowUpCrimsonCoreBurst: { steelCharge: 23.8 },
        SpecialAttackWitheredInFrost: { steelCharge: 4.8 },
        EXSpecialAttackRainingIronPetals: { steelCharge: 29.7 },
        ChainAttackTempestOfFrostyPetals: { steelCharge: 29.5 },
        UltimateClockworkGardenBloom: {
          steelCharge: mindscape >= 1 ? 80 : 60,
        },
      },
      spending: [
        {
          by: ['Seed', ...(vanguard ? [vanguard.key] : [])],
          spent: 'energy',
          resource: 'steelCharge',
          each: 0.5,
        },
      ],
    }
  },
  Severian: (mindscape) => ({
    resources: [
      {
        key: 'flow',
        initial: mindscape >= 6 ? 180 : mindscape >= 2 ? 150 : 0,
        cap: mindscape >= 6 ? 180 : 150,
      },
      { key: 'windborne', initial: 0, cap: 2 },
      // Raging Whirlwind takes a dodge, or a Shadowflash above the cap. The first
      // one stands for dodges during Basic Attacks.
      { key: 'ragingWhirlwind', initial: 1, cap: 2 },
    ],
    gains: {
      BasicAttackSwiftEdge4thHit: { flow: 20 },
      BasicAttackSwiftEdgeOnSuccessful4SequencePerfectDodge: {
        flow: 35,
        windborne: 1,
      },
      BasicAttackBlazingSpiral: { flow: 35 },
      // The averages of recordings, which include dodges
      EXSpecialAttackInstantWindRendCombo: {
        flow: 8,
        windborne: 0.6,
        ragingWhirlwind: 0.6,
      },
      // For the Perfect Dodge before it
      DodgeCounterTreetopKill: { flow: 15, windborne: 1 },
      ChainAttackFrostBladeReap: {
        flow: mindscape >= 1 ? 50 : 35,
        windborne: 0.06,
        ragingWhirlwind: 0.35,
      },
      EntrySkillClearingTime: { windborne: 0.2, ragingWhirlwind: 0.1 },
      BasicAttackSwiftEdge3rdHit: { windborne: 0.07 },
      UltimateAnnihilatingWindstorm: { flow: 100 },
      ...(mindscape >= 1 && {
        BasicAttackAzureWindShadowHunt: {
          windborne: 1,
          ...(mindscape >= 6 && { flow: 25 }),
        },
      }),
    },
    costs: {
      BasicAttackAzureWindShadowHunt: { flow: 100 },
      EntrySkillClearingTime: { windborne: 1 },
      BasicAttackBlazingSpiral: { ragingWhirlwind: 1 },
    },
  }),
  // Without a Flag Order, the Wishcore only comes with the next one.
  Sunbringer: (mindscape) => {
    const wish = unlocks(
      'UltimateOnwardTogether',
      'UltimateByThisWishAllThingsRemade'
    )
    return {
      ...wish,
      ...(mindscape >= 2 && {
        gains: {
          ...wish.gains,
          BasicAttackBannerbearerConvergingEdge: { decibels: 200 },
        },
      }),
      decibels: {
        initial: mindscape >= 4 ? 1000 : 0,
        cap: mindscape >= 2 ? 1000 : 0,
      },
    }
  },
  Velina: () => ({
    resources: [{ key: 'windbloom', initial: 45, cap: 135 }],
    gains: each(
      [
        'EXSpecialAttackWindShearPurifyingRise',
        'EXSpecialAttackWindShearTripleDeathblow',
      ],
      { windbloom: 45 }
    ),
    costs: { EXSpecialAttackWindShearEyeOfTheStorm: { windbloom: 90 } },
  }),
  YeShunguang: (mindscape) => ({
    ...unlocks('UltimateChasingStorms', 'UltimateCleavingHeavens'),
    ...startsWith(4, 1000)(mindscape),
  }),
  // The Decibels pay for the Ether Veil that unlocks the Ultimate. She gets 10
  // for each percent of HP that she loses, which was 28 to 33 per second in all
  // nine recorded fights.
  Yidhari: (mindscape) => {
    // Surging Cold and Crushing Pursuit open Glacial Crush. Mindscape 1 also
    // chains a second one.
    const crushes = mindscape >= 1 ? 2 : 1
    const surge = { surgingCold: 1 }
    return {
      resources: [
        // It has to meet an attack of the enemy or hit a Stunned one. In
        // recordings, 77 of 93 followed an Ultimate or a Chain Attack.
        { key: 'surgingCold', initial: 0, cap: 1 },
        { key: 'glacialCrush', initial: 0, cap: crushes },
      ],
      gains: {
        ChainAttackFrostboundOath: surge,
        ChainAttackFrostboundOathInEtherVeilWellspring: surge,
        UltimateFinalActCrossingTheRiverOfRegret: surge,
        FrostsCrushingWeight: surge,
        // The average of the others
        BasicAttackFrostbiteEmbraceLevel3ChargedSmash: { surgingCold: 0.1 },
        SpecialAttackSurgingColdCrushingPursuit: { glacialCrush: crushes },
      },
      costs: {
        SpecialAttackSurgingColdCrushingPursuit: surge,
        EXSpecialAttackGlacialCrushEXSpecialAttackGlacialCrush: {
          glacialCrush: 1,
        },
        UltimateFinalActCrossingTheRiverOfRegret: { decibels: 3000 },
      },
      // Every 1% of HP that she loses gives 10. This is the average of
      // recordings.
      decibels: { perSecond: 30 },
    }
  },
  Yixuan: (mindscape) => ({
    resources: [
      { key: 'techniquePoints', initial: mindscape >= 1 ? 120 : 0, cap: 120 },
    ],
    spending: [
      {
        by: ['Yixuan'],
        spent: 'adrenaline',
        resource: 'techniquePoints',
        each: 0.667,
      },
    ],
    costs: { UltimateEndlessTalismanSuppression: { techniquePoints: 120 } },
  }),
}
const has = (
  squad: readonly KitMember[],
  except: CharacterKey,
  specialties: readonly string[]
) =>
  squad.some(
    ({ key }) =>
      key !== except && specialties.includes(getCharacterMeta(key).specialty)
  )

/** The resources of a member's kit in this squad */
export function kitResources(
  { key, mindscape = 0 }: KitMember,
  squad: readonly KitMember[]
): KitResources & {
  /** Decibels for using an Ultimate */
  forUltimate: number
} {
  const kit = kits[key]?.(mindscape, squad) ?? {}
  // Ju Fufu's Additional Ability
  const withJuFufu =
    squad.some((m) => m.key === 'JuFufu') &&
    has(squad, 'JuFufu', ['attack', 'rupture'])
  const { specialty } = getCharacterMeta(key)
  return {
    resources: kit.resources ?? [],
    costs: kit.costs ?? {},
    gains: kit.gains ?? {},
    needs: kit.needs ?? {},
    during: kit.during ?? {},
    openings: kit.openings ?? [],
    spending: kit.spending ?? [],
    rewards: kit.rewards ?? [],
    decibels: {
      initial: kit.decibels?.initial ?? 0,
      perSecond: kit.decibels?.perSecond ?? 0,
      cap: (kit.decibels?.cap ?? 0) + (withJuFufu ? 1000 : 0),
    },
    forUltimate:
      withJuFufu && (specialty === 'attack' || specialty === 'rupture')
        ? 300
        : 0,
  }
}
