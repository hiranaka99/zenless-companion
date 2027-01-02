import type { Period } from '@zenless-companion/zzz/simulation'

const length = ({ atMs, endMs }: Period) => Math.max(0, endMs - atMs)

/** The share of `within` that the periods cover. Neither list has overlaps. */
export function uptime(periods: readonly Period[], within: readonly Period[]) {
  const total = within.reduce((sum, part) => sum + length(part), 0)
  const covered = within.reduce(
    (sum, part) =>
      periods.reduce(
        (sum, { atMs, endMs }) =>
          sum +
          length({
            atMs: Math.max(atMs, part.atMs),
            endMs: Math.min(endMs, part.endMs),
          }),
        sum
      ),
    0
  )
  return total ? covered / total : 0
}

/** Periods that follow each other without a gap, such as those of stacks */
export function joined(periods: readonly Period[]): Period[] {
  const result: Period[] = []
  for (const { atMs, endMs } of periods) {
    const last = result.at(-1)
    if (last && last.endMs >= atMs) last.endMs = Math.max(last.endMs, endMs)
    else result.push({ atMs, endMs })
  }
  return result
}

/** The value of the latest step at a time. Before the first one, it is 0 */
export const valueAt = (
  steps: readonly { atMs: number; value: number }[],
  ms: number
) => steps.filter(({ atMs }) => atMs <= ms).at(-1)?.value ?? 0
