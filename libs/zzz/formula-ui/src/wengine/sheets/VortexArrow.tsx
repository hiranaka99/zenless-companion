import * as VortexArrow from '@zenless-companion/zzz/formula/meta/wengine/VortexArrow'
import { fieldForBuff } from '../../util'
import { wengineSheet } from '../components'

const key = 'VortexArrow'
const buff = VortexArrow.buffs

export default wengineSheet(key, [
  {
    type: 'fields',
    fields: [fieldForBuff(buff.passive_daze_)],
  },
])
