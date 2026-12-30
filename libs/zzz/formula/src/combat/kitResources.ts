import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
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

export type KitResources = {
  resources: Omit<CombatResource, 'owner'>[]
  /** By action */
  costs: Readonly<Record<string, Readonly<Record<string, number>>>>
  /** By action */
  gains: Readonly<Record<string, Readonly<Record<string, number>>>>
  openings: readonly KitOpening[]
  /** On top of what every member has */
  decibels: { initial: number; cap: number }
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

const startsWith =
  (from: number, initial: number) =>
  (mindscape: number): Kit =>
    mindscape >= from ? { decibels: { initial } } : {}

const kits: Kits = {
  Alice: startsWith(2, 1000),
  Aria: startsWith(6, 1200),
  AstraYao: startsWith(1, 1000),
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
  Evelyn: startsWith(1, 1500),
  Harumasa: (mindscape) =>
    mindscape >= 4
      ? {
          gains: Object.fromEntries(
            ['1st', '2nd', '3rd'].map((n) => [
              `DashAttackHitenNoTsuruSlash${n}Hit`,
              { decibels: 30 },
            ])
          ),
        }
      : {},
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
  YeShunguang: (mindscape) => ({
    ...unlocks('UltimateChasingStorms', 'UltimateCleavingHeavens'),
    ...startsWith(4, 1000)(mindscape),
  }),
  Yixuan: (mindscape) => ({
    resources: [
      { key: 'techniquePoints', initial: mindscape >= 1 ? 120 : 0, cap: 120 },
    ],
    costs: { UltimateEndlessTalismanSuppression: { techniquePoints: 120 } },
  }),
}
/** Yixuan gains them for the Adrenaline that she uses. */
export const techniquePerAdrenaline = 0.667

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
    openings: kit.openings ?? [],
    decibels: {
      initial: kit.decibels?.initial ?? 0,
      cap: (kit.decibels?.cap ?? 0) + (withJuFufu ? 1000 : 0),
    },
    forUltimate:
      withJuFufu && (specialty === 'attack' || specialty === 'rupture')
        ? 300
        : 0,
  }
}
