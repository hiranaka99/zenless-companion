import { indexFormulas } from '@zenless-companion/game-opt/engine'
import { setDebugMode } from '@zenless-companion/pando/engine'
import { Calculator } from '../calculator'
import { data } from '.'
import { compileKeys } from './compile'
import type { TagMapNodeEntries } from './util'

// Validate every sheet once, then add each test squad as its own overlay.
setDebugMode(true)
const keys = compileKeys()
const catalog = indexFormulas(keys, data)

export function testCalculator(entries: TagMapNodeEntries) {
  return new Calculator(keys, indexFormulas(keys, entries, catalog))
}
