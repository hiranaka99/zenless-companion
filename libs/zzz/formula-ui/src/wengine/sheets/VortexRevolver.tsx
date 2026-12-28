import * as VortexRevolver from '@zenless-companion/zzz/formula/meta/wengine/VortexRevolver'
import { fieldForBuff } from '../../util'
import { wengineSheet } from '../components'

const key = 'VortexRevolver'
const buff = VortexRevolver.buffs

export default wengineSheet(key, [
  {
    type: 'fields',
    fields: [fieldForBuff(buff.passive_exSpecial_daze_)],
  },
])
