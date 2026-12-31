import type {
  Period,
  SimulationReport,
} from '@zenless-companion/zzz/simulation'

/** The part of the fight that the chart shows */
export type View = Period

/** A shorter one has too little to see. */
export const minViewMs = 2000

export const wholeFight = (durationMs: number): View => ({
  atMs: 0,
  endMs: durationMs,
})
export const isSameView = (a: View, b: View) =>
  a.atMs === b.atMs && a.endMs === b.endMs

/** The view of this length closest to a start, within the fight */
export function viewFrom(atMs: number, ms: number, durationMs: number): View {
  const length = Math.round(Math.min(durationMs, Math.max(minViewMs, ms)))
  const from = Math.round(Math.min(durationMs - length, Math.max(0, atMs)))
  return { atMs: from, endMs: from + length }
}

/** Shows this part, with some time around it if it is very short */
export function viewOf({ atMs, endMs }: Period, durationMs: number): View {
  const ms = Math.max(minViewMs, endMs - atMs)
  return viewFrom((atMs + endMs - ms) / 2, ms, durationMs)
}

/**
 * Shows this many times as much time.
 * @param around Stays where it is in the view, as far as the fight allows.
 * Defaults to the middle
 */
export function zoomed(
  { atMs, endMs }: View,
  times: number,
  durationMs: number,
  around = (atMs + endMs) / 2
): View {
  const middle = Math.min(endMs, Math.max(atMs, around))
  const share = (middle - atMs) / (endMs - atMs)
  const ms = Math.min(durationMs, Math.max(minViewMs, (endMs - atMs) * times))
  return viewFrom(middle - share * ms, ms, durationMs)
}

const barSteps = [250, 500, 1000, 2000, 3000, 5000, 10000]
/** How long a bar of damage lasts, so that at most 60 of them fit in a view */
export const barMs = ({ atMs, endMs }: View) =>
  barSteps.find((ms) => (endMs - atMs) / ms <= 60) ?? 30000

/** Decimals of the seconds that tell the bars apart */
export const digitsOf = (view: View) => {
  const ms = barMs(view)
  return ms >= 1000 ? 0 : ms === 500 ? 1 : 2
}

/** The squad's damage in every step of the fight that the view shows */
export function damageBars(
  {
    slices,
    sliceMs,
    durationMs,
  }: Pick<SimulationReport, 'slices' | 'sliceMs' | 'durationMs'>,
  view: View
) {
  const ms = barMs(view)
  const bars: (Period & { damage: number })[] = []
  for (
    let atMs = Math.floor(view.atMs / ms) * ms;
    atMs < view.endMs;
    atMs += ms
  ) {
    const endMs = Math.min(durationMs, atMs + ms)
    const damage = slices
      .slice(Math.round(atMs / sliceMs), Math.round((atMs + ms) / sliceMs))
      .reduce((sum, value) => sum + value, 0)
    bars.push({ atMs, endMs, damage })
  }
  return bars
}

const tickSteps = [1000, 2000, 5000, 10000, 15000, 30000]
/** Round times to write below the chart */
export function ticks({ atMs, endMs }: View) {
  const ms = tickSteps.find((step) => (endMs - atMs) / step <= 6) ?? 60000
  const first = Math.ceil(atMs / ms)
  return Array.from(
    { length: Math.floor(endMs / ms) - first + 1 },
    (_, i) => (first + i) * ms
  )
}
