import { demoMode } from './addresses'

// Layout and recent picks normally follow the device across slots. Keep
// demo choices for this document only, just like its inventory.
const temporary = new Map<string, string>()
/** Undefined if the browser blocks its storage. */
export function readPreference(key: string) {
  if (demoMode) return temporary.get(key)
  try {
    return localStorage.getItem(key)
  } catch {
    return undefined
  }
}
/** Blocked or full storage only means that the choice isn't remembered. */
export function savePreference(key: string, value: string) {
  if (demoMode) temporary.set(key, value)
  else
    try {
      localStorage.setItem(key, value)
    } catch {}
}
