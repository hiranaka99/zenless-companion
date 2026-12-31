import {
  ToggleGroup,
  ToggleGroupItem,
} from '@zenless-companion/zzz/kit/toggle-group'
import { readPreference, savePreference } from '@zenless-companion/zzz/util'
import { LayoutGridIcon, Rows3Icon } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

const views = { cards: LayoutGridIcon, table: Rows3Icon }
export type GearView = keyof typeof views

const storageKey = 'zenlessGearView'
const listeners = new Set<() => void>()
// Storage can be turned off. The choice then lasts until the page reloads.
let current: GearView | undefined

function read(): GearView {
  if (current) return current
  try {
    current = readPreference(storageKey) === 'table' ? 'table' : 'cards'
  } catch {
    current = 'cards'
  }
  return current
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function setGearView(view: GearView) {
  current = view
  try {
    savePreference(storageKey, view)
  } catch {}
  for (const listener of listeners) listener()
}

/** How both Gear pages show their gear. This browser remembers the choice. */
export function useGearView() {
  return useSyncExternalStore(subscribe, read)
}

export function GearViewToggle() {
  const { t } = useTranslation('disc')
  const view = useGearView()
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      aria-label={t('gear.view')}
      value={view}
      onValueChange={(view) => {
        if (view) setGearView(view as GearView)
      }}
    >
      {Object.entries(views).map(([key, Icon]) => (
        <ToggleGroupItem
          key={key}
          value={key}
          aria-label={t(`gear.${key}`)}
          title={t(`gear.${key}`)}
          className="pointer-coarse:h-11 pointer-coarse:min-w-11"
        >
          <Icon />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
