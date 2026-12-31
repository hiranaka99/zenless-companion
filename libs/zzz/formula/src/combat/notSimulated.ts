import type { CharacterKey } from '@zenless-companion/zzz/consts'

type Gap = string | { what: string; mindscape: number }

const ofMindscape = (what: string, mindscape: number): Gap => ({
  what: `${what} of Mindscape ${mindscape}`,
  mindscape,
})

/**
 * Larger parts of kits that a generated rotation leaves out, so these Agents
 * come out too low. No recorded fight shows how large they are.
 */
const gaps: Partial<Record<CharacterKey, readonly Gap[]>> = {
  Remielle: [ofMindscape('the special Voidflares', 1)],
  Vivian: [ofMindscape('the special Abloom', 6)],
  Yanagi: [ofMindscape('the extra thrusts', 2)],
  Yidhari: ['Decibels from lost HP', 'Ether Veil: Wellspring'],
  Yixuan: [ofMindscape('Endless Talisman Suppression - Break', 2)],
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
