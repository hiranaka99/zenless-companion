import type { CharacterKey } from '@zenless-companion/zzz/consts'

type Gap = string | { what: string; mindscape: number }

const ofMindscape = (what: string, mindscape: number): Gap => ({
  what: `${what} of Mindscape ${mindscape}`,
  mindscape,
})

/**
 * Larger parts of kits that a generated rotation leaves out, so these Agents
 * come out too low. Those of Harumasa, Dialyn, Nekomata, Norma, Sunbringer and
 * Kafka were at least 2% of the Agent's damage in 135 recorded fights. No fight
 * shows the size of the others.
 */
const gaps: Partial<Record<CharacterKey, readonly Gap[]>> = {
  Dialyn: [ofMindscape('the extra attack', 6)],
  Harumasa: [ofMindscape('the explosion', 6)],
  Kafka: ['Polarity Disorder damage'],
  NangongYu: [
    ofMindscape('the Polarity Disorder', 2),
    ofMindscape('Vibrato: Modified', 6),
  ],
  Nekomata: ['the claw attacks of the Core Passive'],
  Norma: [ofMindscape('the missiles', 6)],
  Remielle: [ofMindscape('the special Voidflares', 1)],
  Sunbringer: ['Emberburst damage'],
  Vivian: [ofMindscape('the special Abloom', 6)],
  Yanagi: [ofMindscape('the extra thrusts', 2)],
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
