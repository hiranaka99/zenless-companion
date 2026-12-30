import type { CharacterKey } from '@zenless-companion/zzz/consts'

const abloom = 'Abloom damage'
const vortex = 'Vortex damage'

/**
 * Larger parts of kits that a generated rotation leaves out, so these Agents
 * come out too low. In recorded fights, Abloom was 11% to 74% of the damage of
 * the Agents who list it here, and Luminize 95% of Remielle's.
 */
const gaps: Partial<Record<CharacterKey, readonly string[]>> = {
  Aria: [abloom],
  Grace: [abloom],
  NangongYu: [abloom],
  Phoenix: [abloom],
  Promeia: [abloom, 'Decibels from Abloom'],
  Remielle: ['Luminize damage'],
  Sunbringer: ['Emberburst damage'],
  Velina: [abloom, vortex],
  Vivian: [abloom],
  Yanagi: ['Polarity Disorder damage'],
  Yidhari: ['Decibels from lost HP', 'Ether Veil: Wellspring'],
}

export type NotSimulated = { key: CharacterKey; what: readonly string[] }

/** What a generated rotation leaves out for these Agents */
export const notSimulated = (
  squad: readonly {
    key: CharacterKey
    actions?: { visits: readonly unknown[] }
  }[]
): NotSimulated[] =>
  squad.flatMap(({ key, actions }) => {
    const what = [
      ...(actions?.visits.length ? [] : ['No recordings of this Agent']),
      ...(gaps[key] ?? []),
    ]
    return what.length ? [{ key, what }] : []
  })
