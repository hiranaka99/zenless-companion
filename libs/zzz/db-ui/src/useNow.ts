import { useEffect, useState } from 'react'

const read = () => Math.floor(Date.now() / 1000)

/** The time in Unix seconds, kept up to date to the minute. */
export function useNow() {
  const [now, setNow] = useState(read)
  useEffect(() => {
    const update = () => {
      if (!document.hidden) setNow(read())
    }
    const timer = setInterval(update, 60_000)
    // Browsers slow down timers in hidden tabs.
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return now
}
