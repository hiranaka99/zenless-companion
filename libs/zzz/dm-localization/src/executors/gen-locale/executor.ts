import { dumpBangboos } from './lib/dumpBangboos'
import { dumpChars } from './lib/dumpChars'
import { dumpDiscs } from './lib/dumpDiscs'
import { dumpTooltips } from './lib/dumpTooltips'
import { dumpWengines } from './lib/dumpWengines'

export default async function genLocale() {
  const fileDir = `${process.env['NX_WORKSPACE_ROOT']}/libs/zzz/dm-localization/assets/locales/en`

  dumpChars(fileDir)
  dumpDiscs(fileDir)
  dumpWengines(fileDir)
  dumpBangboos(fileDir)
  dumpTooltips(fileDir)

  return { success: true }
}
