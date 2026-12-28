import { defaultWorkerCount } from '@zenless-companion/zzz/ui/components'
import { useSyncExternalStore } from 'react'

export type SearchSetting =
  | 'sets'
  | 'mainStats'
  | 'limits'
  | 'secondStat'
  | 'keepGear'
  | 'wengine'
  | 'setConditionals'
  | 'levels'
  | 'count'

export const settingId = (setting: SearchSetting) => `opt-setting-${setting}`

const rowButton = (setting: SearchSetting) =>
  document
    .getElementById(settingId(setting))
    ?.querySelector<HTMLButtonElement>('button[aria-expanded]')

/** For what goes away once it is used, and changes this setting. */
export const focusSetting = (setting: SearchSetting) =>
  rowButton(setting)?.focus()

/** The settings are apart from the results, whose messages lead to them. */
export function openSetting(setting: SearchSetting) {
  const button = rowButton(setting)
  button?.focus()
  if (button?.getAttribute('aria-expanded') === 'false') button.click()
}

let chosenWorkers: number | undefined
const listeners = new Set<() => void>()

export function setWorkers(count: number) {
  chosenWorkers = count
  for (const listener of listeners) listener()
}

/** How many workers search. Until the page is closed, as it isn't saved. */
export const useWorkers = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => chosenWorkers ?? defaultWorkerCount()
  )
