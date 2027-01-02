import type { Tree } from '@nx/devkit'
import genDiscIndex from './genDiscIndex'
import genSheet from './genSheet'
import { sheetKeys, sheetTypes } from './sheetKeys'

export default async function genSheetGenerator(tree: Tree) {
  for (const sheet_type of sheetTypes)
    for (const sheet of sheetKeys[sheet_type])
      genSheet(tree, { sheet_type, sheet })
  await genDiscIndex(tree)
}
