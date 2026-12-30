import type { CharacterKey } from '@zenless-companion/zzz/consts'

const abloom = 'Abloom damage'
const polarity = 'Polarity Disorder damage'
const vortex = 'Vortex damage'

type Gap = string | { what: string; mindscape: number }

/**
 * Larger parts of kits that a generated rotation leaves out, so these Agents
 * come out too low. Each was at least 2% of the Agent's damage in 135 recorded
 * fights. Abloom was up to 74%, Vortex 68% and Luminize 95%.
 */
const gaps: Partial<Record<CharacterKey, readonly Gap[]>> = {
  Aria: [abloom],
  Burnice: [abloom],
  Dialyn: [{ what: 'the extra attack of Mindscape 6', mindscape: 6 }],
  Grace: [abloom],
  Harumasa: [{ what: 'the explosion of Mindscape 6', mindscape: 6 }],
  Kafka: [polarity],
  NangongYu: [abloom, polarity],
  Nekomata: ['the claw attacks of the Core Passive'],
  Norma: [{ what: 'the missiles of Mindscape 6', mindscape: 6 }],
  Phoenix: [abloom],
  Promeia: [abloom, 'Decibels from Abloom'],
  Remielle: ['Luminize damage'],
  Roxy: [vortex],
  Sunbringer: ['Emberburst damage'],
  Velina: [abloom, vortex],
  Vivian: [abloom],
  Yanagi: [polarity],
  Yidhari: ['Decibels from lost HP', 'Ether Veil: Wellspring'],
}

export type NotSimulated = { key: CharacterKey; what: readonly string[] }

/** What a generated rotation leaves out for these Agents */
export const notSimulated = (
  squad: readonly {
    key: CharacterKey
    /** Defaults to 0 */
    mindscape?: number
    actions?: { visits: readonly unknown[] }
  }[]
): NotSimulated[] =>
  squad.flatMap(({ key, mindscape = 0, actions }) => {
    const what = [
      ...(actions?.visits.length ? [] : ['No recordings of this Agent']),
      ...(gaps[key] ?? []).flatMap((gap) =>
        typeof gap === 'string'
          ? [gap]
          : mindscape >= gap.mindscape
            ? [gap.what]
            : []
      ),
    ]
    return what.length ? [{ key, what }] : []
  })
