import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import type { score } from './calculate'
export function setsOf(discs: readonly { setKey: DiscSetKey }[]) {
  const counts = new Map<DiscSetKey, number>()
  for (const d of discs) counts.set(d.setKey, (counts.get(d.setKey) ?? 0) + 1)
  return [...counts].map(([key, count]) => ({
    key,
    count,
    bonus: count >= 4 ? 4 : count >= 2 ? 2 : 0,
  }))
}

/** Whether an entry of a request or a preset sets this condition. */
export const setsCondition =
  (c: { src: string | null; sheet: string; condKey: string }) =>
  (o: { agent: string; equipment?: string; name: string }) =>
    o.agent === c.src &&
    (o.equipment ?? o.agent) === c.sheet &&
    o.name === c.condKey

export function gain(
  before: number | null | undefined,
  after: number | null | undefined
) {
  return before && after != null ? (after / before - 1) * 100 : null
}

type Score = Awaited<ReturnType<typeof score>>
export function comparableGain(before: Score, after: Score) {
  return before.availableHits.every(Boolean) &&
    after.availableHits.every(Boolean) &&
    before.unit === after.unit &&
    JSON.stringify(before.hits) === JSON.stringify(after.hits)
    ? gain(before.value, after.value)
    : null
}
