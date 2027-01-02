import { useMedia } from '@zenless-companion/common/react-util'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

const cycleTime = 10_000

function followHidden(notify: () => void) {
  document.addEventListener('visibilitychange', notify)
  return () => document.removeEventListener('visibilitychange', notify)
}

/**
 * Shows one Agent after the other, starting with the first. `held` stops it for
 * the moment. Choosing an Agent stops it until the player presses play.
 */
export function useCycle(agents: readonly CharacterKey[], held: boolean) {
  const [shown, setShown] = useState(agents[0])
  const [wanted, setWanted] = useState<boolean>()
  const hidden = useSyncExternalStore(followHidden, () => document.hidden)
  const reduced = useMedia('(prefers-reduced-motion: reduce)')

  // The Agent can leave the roster while it is shown.
  const index = Math.max(agents.indexOf(shown), 0)
  const agent = agents[index]
  const next = agents[(index + 1) % agents.length]
  const canPlay = agents.length > 1
  const playing = canPlay && (wanted ?? !reduced)
  const running = playing && !held && !hidden
  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => setShown(next), cycleTime)
    return () => clearTimeout(timer)
  }, [running, next])

  const choose = useCallback((key: CharacterKey) => {
    setShown(key)
    setWanted(false)
  }, [])

  return {
    agent,
    next: playing ? next : undefined,
    canPlay,
    playing,
    setPlaying: setWanted,
    choose,
  }
}
