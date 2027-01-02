import type { Tree } from '@nx/devkit'
import { isIn } from '@zenless-companion/common/util'
import genDiscIndex from './genDiscIndex'
import genSheet from './genSheet'
import type { GenSheetGeneratorSchema } from './schema'
import { sheetKeys, sheetTypes } from './sheetKeys'

export default async function genSheetGenerator(
  tree: Tree,
  options: GenSheetGeneratorSchema
) {
  const { sheet_type, sheet } = options
  if (!isIn(sheetTypes, sheet_type)) return console.error('Invalid sheet type')
  if (!isIn(sheetKeys[sheet_type], sheet))
    return console.error(`No ${sheet_type} sheet with key ${sheet}.`)

  genSheet(tree, options, true)
  // Agent and W-Engine sheets are discovered by Vite's dynamic imports.
  if (sheet_type === 'disc') await genDiscIndex(tree)
  console.log('Generated sheet.')
}
