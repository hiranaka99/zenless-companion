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

export const setupSectionId = (key: string) => `opt-section-${key}`
export const searchControlsId = 'opt-search-controls'
export const hitModeId = 'opt-hit-mode'
export const targetOptionsId = 'opt-target-options'
export const targetButtonId = 'opt-target'
export const enemyPickerId = 'opt-enemy-picker'
export const searchButtonId = 'opt-search'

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
export const settingButton = (key: string) =>
  document
    .getElementById(setupSectionId(key))
    ?.querySelector<HTMLButtonElement>('button[aria-expanded]')

/** Shows the editor of a setting. */
export function openSetting(key: string) {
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
