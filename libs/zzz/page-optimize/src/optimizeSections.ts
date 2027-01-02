export type OptimizeTab = 'setup' | 'optimize'

export const tabId = (tab: OptimizeTab) => `opt-tab-${tab}`
export const panelId = (tab: OptimizeTab) => `opt-panel-${tab}`

/** The rows of the Agent's setup. Each opens its editor. */
export type SetupSection =
  | 'teammates'
  | 'enemyStats'
  | 'Conditionals'
  | 'bonusStats'
  | 'anomaly'
  | 'emberburst'
  | 'eq'
  | 'charSheet'

/** What a search can use and has to reach. Each opens its editor. */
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

type SettingKey = SetupSection | SearchSetting

export const settingId = (key: SettingKey) => `opt-setting-${key}`
export const searchControlsId = 'opt-search-controls'
export const hitModeId = 'opt-hit-mode'
export const targetOptionsId = 'opt-target-options'
export const targetButtonId = 'opt-target'
export const enemyPickerId = 'opt-enemy-picker'
export const searchButtonId = 'opt-search'
export const searchRequirementsId = 'opt-search-requirements'

export const searchFeedbackClass =
  'scroll-mt-[calc(var(--zo-header-h,0px)+var(--zo-commandbar-h,0px)+0.5rem)] scroll-mb-[calc(var(--zo-searchbar-h,0px)+0.5rem)] rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring lg:scroll-mb-2'

/** Show the response to a search between the sticky bars. */
export function revealSearchFeedback(
  node: HTMLElement,
  focus: boolean,
  first?: HTMLElement | null
) {
  if (focus) node.focus({ preventScroll: true })
  const box = node.getBoundingClientRect()
  const style = getComputedStyle(node)
  const top = Number.parseFloat(style.scrollMarginTop) || 0
  const bottom = Number.parseFloat(style.scrollMarginBottom) || 0
  const end = first?.getBoundingClientRect().bottom ?? box.bottom
  if (box.top >= top && end <= window.innerHeight - bottom) return
  node.scrollIntoView({
    block: 'start',
    behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth',
  })
}

/** For controls that go away or disable themselves once they are used. */
export function focusSearchControls() {
  document.getElementById(searchControlsId)?.focus({ preventScroll: true })
}

/** For what changes whose target is used, as that button names it. */
export function focusTargetButton() {
  document.getElementById(targetButtonId)?.focus({ preventScroll: true })
}

/** Opens the hit mode menu, or on phones the options that it is folded into. */
export function openHitMode() {
  const button =
    document.getElementById(hitModeId) ??
    document.getElementById(targetOptionsId)
  button?.focus()
  button?.click()
}

/** The row of a setting, which opens its editor. */
export const settingButton = (key: SettingKey) =>
  document
    .getElementById(settingId(key))
    ?.querySelector<HTMLButtonElement>('button[aria-expanded]')

/** For what goes away once it is used, and changes this setting. */
export const focusSetting = (key: SearchSetting) => settingButton(key)?.focus()

/** Shows the editor of a setting. */
export function openSetting(key: SettingKey) {
  const button = settingButton(key)
  if (!button) return
  button.scrollIntoView({ block: 'nearest' })
  button.focus({ preventScroll: true })
  if (button.ariaExpanded !== 'true') button.click()
}

/**
 * For when the focused control is taken away. Stay in the same bar, or on wide
 * windows, which have no tabs, near the button that starts a search.
 */
export function focusSelectedTab() {
  if (document.activeElement !== document.body) return
  const next =
    document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]') ??
    document.getElementById(searchButtonId)
  next?.focus()
}
