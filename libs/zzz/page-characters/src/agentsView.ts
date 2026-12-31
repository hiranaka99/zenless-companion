import { useMediaQueryUp } from '@zenless-companion/common/react-util'
import { readPreference, savePreference } from '@zenless-companion/zzz/util'
import { useState } from 'react'

const views = ['grid', 'table'] as const
export type AgentsView = (typeof views)[number]

// Not `zzz_`: that prefix marks what belongs to a database.
const storageKey = 'zzzAgentsView'

function storedView(): AgentsView {
  try {
    const stored = readPreference(storageKey)
    return views.find((view) => view === stored) ?? 'grid'
  } catch {
    return 'grid'
  }
}

/** How this browser shows the roster. */
export function useAgentsView() {
  const [view, setView] = useState(storedView)
  return [
    view,
    (next: AgentsView) => {
      setView(next)
      try {
        savePreference(storageKey, next)
      } catch {
        // The choice then lasts until the page closes.
      }
    },
  ] as const
}

const columns = { xs: 2, sm: 4, md: 5, lg: 7, xl: 9 }

/** About how many Agents fit next to each other in the grid. */
export function useAgentColumns() {
  return columns[useMediaQueryUp()]
}
