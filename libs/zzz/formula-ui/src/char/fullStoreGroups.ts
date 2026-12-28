import type { AttributeColor } from '@zenless-companion/zzz/kit/agent-figure'

/** Voidflares of one kind and attribute in Remielle's full store */
export type FullStoreGroup = {
  kind: 'special' | 'ordinary'
  attribute: AttributeColor
  count: number
}

/**
 * The full store's Voidflares grouped by kind and attribute, Special
 * Voidflares first as the oldest, then ordinary ones in slot order
 * @param special Special Voidflares in the store
 * @param flux Attribute of the Special Voidflares, if known
 * @param ordinary Attribute of each ordinary Voidflare, undefined if unknown
 * @returns undefined while any stored Voidflare's attribute is unknown
 */
export function fullStoreGroups(
  special: number,
  flux: AttributeColor | undefined,
  ordinary: readonly (AttributeColor | undefined)[]
): FullStoreGroup[] | undefined {
  if ((special && !flux) || ordinary.includes(undefined)) return undefined
  const counts = new Map<AttributeColor, number>()
  for (const attribute of ordinary)
    counts.set(attribute!, (counts.get(attribute!) ?? 0) + 1)
  return [
    ...(special && flux
      ? [{ kind: 'special' as const, attribute: flux, count: special }]
      : []),
    ...Array.from(counts, ([attribute, count]) => ({
      kind: 'ordinary' as const,
      attribute,
      count,
    })),
  ]
}
