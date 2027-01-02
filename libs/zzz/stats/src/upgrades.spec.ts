import { expect, it } from 'vitest'
import { getUpgradeCosts } from './executors/gen-stats/src/upgradeCosts'
import { upgradeCosts } from './upgrades'

it('preserves every upgrade step', () => {
  expect(upgradeCosts).toEqual(getUpgradeCosts())
})
