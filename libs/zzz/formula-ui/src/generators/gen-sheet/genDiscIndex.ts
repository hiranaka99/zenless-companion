import { writeFileSync } from 'node:fs'
import { workspaceRoot } from '@nx/devkit'
import { formatText } from '@zenless-companion/common/pipeline'
import { allDiscSetKeys } from '@zenless-companion/zzz/consts'

export default async function genDiscIndex() {
  const path = `${workspaceRoot}/libs/zzz/formula-ui/src/disc/sheets/index.ts`
  const index = `
// WARNING: Generated file, do not modify
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import type { DiscSheet } from '../components/discSheet'
${allDiscSetKeys
  .map((setKey) => `import ${setKey} from './${setKey}'`)
  .join('\n')}

export const discUiSheets: Record<DiscSetKey, DiscSheet> = {
  ${allDiscSetKeys.join('\n,  ')}
}
  `
  const formatted = await formatText('index.ts', index)
  writeFileSync(path, formatted)
}
