export * from './discSortUtil'

/** Inventory copy number shown in Review, the editor and build comparisons. */
export function gearCopyNumber(id: string) {
  return id.replace(/^zzz_(disc|wengine)_/, '')
}

/** Never rounds a chance to certain or impossible. */
export function chanceText(chance: number) {
  const percent = Math.round(chance * 100)
  if (percent === 0 && chance > 0) return '<1%'
  if (percent === 100 && chance < 1) return '>99%'
  return `${percent}%`
}
