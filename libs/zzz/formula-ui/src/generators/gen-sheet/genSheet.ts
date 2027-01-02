import { join } from 'node:path'
import { generateFiles, type Tree } from '@nx/devkit'
import type { GenSheetGeneratorSchema } from './schema'

export default function genSheet(
  tree: Tree,
  options: GenSheetGeneratorSchema,
  verbose = false
) {
  const { sheet_type, sheet } = options
  const dir = `libs/zzz/formula-ui/src/${sheet_type}/sheets`
  const file = `${dir}/${sheet}.tsx`
  if (!tree.exists(file))
    generateFiles(tree, join(__dirname, sheet_type), dir, options)
  else if (verbose) console.warn(`Sheet at ${file} already exists.`)
}
