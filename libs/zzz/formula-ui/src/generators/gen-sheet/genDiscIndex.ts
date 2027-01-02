import type { Tree } from '@nx/devkit'
import { formatAndWriteFiles } from '@zenless-companion/common/pipeline'
import { allDiscSetKeys } from '@zenless-companion/zzz/consts'

export default async function genDiscIndex(tree: Tree) {
  const index = `import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import type { DiscSheet } from '../components/discSheet'
${allDiscSetKeys
  .map((setKey) => `import ${setKey} from './${setKey}'`)
  .join('\n')}

export const discUiSheets: Record<DiscSetKey, DiscSheet> = {
  ${allDiscSetKeys.join('\n,  ')}
}
`
  await formatAndWriteFiles(
    { 'libs/zzz/formula-ui/src/disc/sheets/index.ts': index },
    '// WARNING: Generated file, do not modify\n',
    tree
  )
}
