import { statSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { getUpgradeCosts } from './executors/gen-stats/src/upgradeCosts'
import { upgradeCosts } from './upgrades'

it('preserves every upgrade step in less than a tenth of the expanded JSON size', () => {
  const source = getUpgradeCosts()
  expect(upgradeCosts).toEqual(source)
  expect(
    statSync(resolve(__dirname, 'upgradeCosts_gen.json')).size
  ).toBeLessThan(JSON.stringify(source).length / 10)
})
