import type { SimulationReport } from '@zenless-companion/zzz/simulation'

export type FightPart = { atMs: number; endMs: number; stunned: boolean }

/** The Stuns and the times between them. One without a visit is left out. */
export function fightParts({
  stuns,
  visits,
  durationMs,
}: Pick<SimulationReport, 'stuns' | 'visits' | 'durationMs'>): FightPart[] {
  const parts: FightPart[] = []
  let from = 0
  for (const { atMs, endMs } of stuns) {
    parts.push({ atMs: from, endMs: atMs, stunned: false })
    parts.push({ atMs, endMs, stunned: true })
    from = endMs
  }
  parts.push({ atMs: from, endMs: durationMs, stunned: false })
  return parts.filter(({ atMs, endMs }) =>
    visits.some((visit) => visit.atMs >= atMs && visit.atMs < endMs)
  )
}
