import type { Tree } from '@nx/devkit'
import { formatAndWriteFiles } from '@zenless-companion/common/pipeline'
import { sheetKeys, sheetTypes } from '../sheetKeys'

const root = 'libs/zzz/formula/src'

export default async function genIndex(tree: Tree, types = sheetTypes) {
  const files: Record<string, string> = {}
  function write(dir: string, source: string) {
    files[`${root}/${dir}/index.ts`] = source
  }

  for (const type of types) {
    const keys = sheetKeys[type]
    if (type !== 'common')
      write(
        `data/${type}`,
        `import type { TagMapNodeEntries } from '../util'
${keys.map((key) => `import ${key} from './sheets/${key}'`).join('\n')}

const data: TagMapNodeEntries[] = [
  ${keys.join(',\n  ')}
]
export default data.flat()
`
      )

    const suffix = type === 'common' ? 'Meta' : ''
    write(
      `meta/${type}`,
      keys
        .map((key) => `export * as ${key}${suffix} from './${key}'`)
        .join('\n')
    )
  }

  write(
    'meta',
    [...sheetTypes]
      .sort()
      .map((type) => `export * from './${type}'`)
      .join('\n')
  )
  await formatAndWriteFiles(
    files,
    '// WARNING: Generated file, do not modify\n',
    tree
  )
}
