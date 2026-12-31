import { demoMode } from './addresses'

// Layout and recent picks normally follow the device across slots. Keep
// demo choices for this document only, just like its inventory.
const temporary = new Map<string, string>()
export function readPreference(key: string) {
  return demoMode ? temporary.get(key) : localStorage.getItem(key)
}
export function savePreference(key: string, value: string) {
  if (demoMode) temporary.set(key, value)
  else localStorage.setItem(key, value)
}
