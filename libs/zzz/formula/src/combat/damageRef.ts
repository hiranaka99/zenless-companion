import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { lookupFormulaRef } from '../formulaRef'
import { formulaCatalog } from '../meta/formulaCatalog'
import { type FormulaRef, isDamageRef } from '../persistence'

const known = new Map<string, FormulaRef>()

/** The damage formula of a row of an Agent */
export function damageRef(sheet: CharacterKey, name: string): FormulaRef {
  const id = `${sheet}.${name}`
  const found = known.get(id)
  if (found) return found
  const entry = formulaCatalog[sheet]?.[name]
  for (const dim of Object.keys(entry?.dims ?? {})) {
    const ref = lookupFormulaRef({ sheet, name, dim })?.ref
    if (!ref || !isDamageRef(ref)) continue
    known.set(id, ref)
    return ref
  }
  throw new Error(`Unknown damage formula: ${sheet} ${name}`)
}
