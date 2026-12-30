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

/** The skill of a row: `Skill_0` and `Skill_aftershock0` both belong to `Skill` */
export const skillOfRow = (row: string) =>
  row.replace(/_(?:aftershock)?\d+$/, '')

/**
 * The row that this build has for a recorded one. From Potential Lv. 1, Soldier
 * 0 - Anby's Chain Attack and Ultimate are other rows, which count as Aftershocks.
 * @returns undefined if the build can't deal it
 */
export const rowOfBuild = (
  sheet: CharacterKey,
  name: string,
  available: (sheet: CharacterKey, formula: FormulaRef) => boolean
): string | undefined =>
  [name, name.replace(/_(\d+)$/, '_aftershock$1')].find(
    (row) =>
      formulaCatalog[sheet]?.[row] && available(sheet, damageRef(sheet, row))
  )
