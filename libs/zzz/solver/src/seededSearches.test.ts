import { objKeyMap, objMap } from '@zenless-companion/common/util'
import { allDiscSlotKeys } from '@zenless-companion/zzz/consts'
import { beforeAll, describe, expect, test } from 'vitest'
import { inventory } from '../benchmarkInventory'
import { benchmarkSearches } from '../benchmarkSearches'
import { expectBestBuilds } from './bruteForceTestUtils'
import { solverPerTest } from './solverTestUtils'

describe('seeded inventories', () => {
  let searches: Awaited<ReturnType<typeof benchmarkSearches>>
  beforeAll(async () => {
    searches = await benchmarkSearches()
  })
  const solver = solverPerTest()

  test('an unsafe total can prune to a small unrestricted Search', async () => {
    const copies = 320
    const fixture = searches['1 hit']
    let total = 0
    const builds = await solver().findBuilds(
      {
        ...fixture,
        allowRainbow: true,
        discsBySlot: objMap(inventory(100), ([disc], slot) =>
          Array.from({ length: copies }, (_, i) => ({
            ...disc,
            id: `${slot}-${i}`,
          }))
        ),
        wengines: Array.from({ length: 9 }, (_, i) => ({
          ...fixture.wengines[0],
          id: `engine-${i}`,
        })),
        numWorkers: 1,
        numOfBuilds: 5,
      },
      (progress) => {
        total = progress.total
      }
    )
    expect(total).toBe(9 * copies ** 6)
    // Every build ties, so only the last slot gets past its first disc.
    expect(builds).toEqual(
      Array.from({ length: 5 }, (_, i) => ({
        value: builds[0].value,
        wengineId: 'engine-0',
        discIds: objKeyMap(
          allDiscSlotKeys,
          (slot) => `${slot}-${slot === '6' ? i : 0}`
        ),
      }))
    )
  })

  test.each([
    '1 hit',
    '3 hits',
    '3 hits, mixed',
    '5 hits',
    'limits',
    'engines, rainbow',
    'support, 3 hits, second stat',
  ])(
    '%s finds the best builds with one and eight workers',
    async (name) => {
      const fixture = searches[name]
      const query = {
        ...fixture,
        hitFrames: fixture.target,
        discsBySlot: inventory(300),
        numOfBuilds: 5,
        numWorkers: 1,
      }
      const builds = await expectBestBuilds(query)
      expect(builds).toHaveLength(5)
      expect(
        await solver().findBuilds({ ...query, numWorkers: 8 }, () => {})
      ).toStrictEqual(builds)
      if (name === 'engines, rainbow') {
        const [a, b] = builds
        expect(b.value).toBe(a.value)
        expect(b.discIds).toStrictEqual(a.discIds)
        expect([a.wengineId, b.wengineId]).toEqual(['engine', 'copy'])
      }
    },
    60000
  )
})
