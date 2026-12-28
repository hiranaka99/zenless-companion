import { type EndgameMode, endgameModes } from '@zenless-companion/zzz/db'
import { useEffect, useRef, useState } from 'react'
import { fetchCurrentPeriods, isCurrent, type Period } from './currentPeriods'

/** Without an entry while it loads, and `null` if it failed. */
export type Periods = Partial<Record<EndgameMode, Period | null>>

/**
 * The current period of each mode, requested when it is needed. Another
 * `attempt` requests what is missing or over by then.
 */
export function useCurrentPeriods(needed: boolean, attempt = 0) {
  const [periods, setPeriods] = useState<Periods>({})
  const known = useRef(periods)
  useEffect(() => {
    if (!needed) return undefined
    const isKnown = (mode: EndgameMode) => {
      const period = known.current[mode]
      return !!period && isCurrent(period)
    }
    // Picking for another Agent needs no new request until a period ends.
    const missing = endgameModes.filter((mode) => !isKnown(mode))
    if (!missing.length) return undefined
    let ignore = false
    const update = (periods: Periods) => {
      if (ignore) return
      known.current = periods
      setPeriods(periods)
    }
    update(
      Object.fromEntries(
        endgameModes.filter(isKnown).map((mode) => [mode, known.current[mode]])
      )
    )
    const { periods, cancel } = fetchCurrentPeriods()
    for (const mode of missing) {
      const add = (period: Period | null) =>
        update({ ...known.current, [mode]: period })
      periods[mode].then(add, () => add(null))
    }
    return () => {
      ignore = true
      cancel()
    }
  }, [needed, attempt])
  return periods
}
