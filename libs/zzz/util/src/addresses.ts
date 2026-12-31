import {
  type CharacterKey,
  isCharacterKey,
} from '@zenless-companion/zzz/consts'

export const koFiUrl = 'https://ko-fi.com/hiranaka'

/** The Optimize page of an Agent, or without one, of the Agent used last. */
export const optimizeAddress = (agent?: CharacterKey) =>
  agent ? `/optimize/${agent}` : '/optimize'

/**
 * The Agent named by the part of an address after its page, such as `Anby` of
 * `/optimize/Anby`. Null if no Agent has that name, undefined without a name.
 */
export function agentInAddress(name: string | undefined) {
  const key = name?.replace(/\/+$/, '')
  if (!key) return undefined
  return isCharacterKey(key) ? key : null
}

/** Live Farming shares the Discs route so switching back keeps the selection. */
export function discView(params: URLSearchParams) {
  const view = params.get('view')
  return view === 'farming' || view === 'review' ? view : 'discs'
}

// Outside the hash router so every page, reload and copied link stays in the
// same kind of account. Entering or leaving starts a separate document.
export const demoMode =
  typeof location !== 'undefined' &&
  new URLSearchParams(location.search).has('demo')
