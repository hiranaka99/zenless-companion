import { objKeyMap } from '@zenless-companion/common/util'
import { allDiscSlotKeys } from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import { randomDevDisc } from '@zenless-companion/zzz/db/devData'

/** The same random discs in every run, to compare benchmarks or exact scores. */
export function inventory(
  size: number,
  create = (i: number): ICachedDisc => ({
    ...randomDevDisc(),
    id: `disc_${i}`,
  })
) {
  const slots = objKeyMap(allDiscSlotKeys, (): ICachedDisc[] => [])
  const random = Math.random
  let seed = 42
  try {
    Math.random = () =>
      (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32
    for (let i = 0; i < size; i++) {
      const disc = create(i)
      slots[disc.slotKey].push(disc)
    }
  } finally {
    Math.random = random
  }
  return slots
}
