export * from './discSortUtil'

/** Inventory copy number shown in Review, the editor and build comparisons. */
export function gearCopyNumber(id: string) {
  return id.replace(/^zzz_(disc|wengine)_/, '')
}
