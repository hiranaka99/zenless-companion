import catalog from './inventory_gen.json'

export const inventoryGroups = ['resources', 'leveling', 'materials'] as const
export type InventoryItem = {
  group: (typeof inventoryGroups)[number]
  name: string
}

const items = new Map<number, InventoryItem>()
for (const group of inventoryGroups)
  for (const [id, name] of Object.entries(catalog[group]))
    items.set(Number(id), { group, name })

export function inventoryItem(id: number) {
  return items.get(id)
}

export const bangbooNames: Partial<Record<number, string>> = catalog.bangboo
