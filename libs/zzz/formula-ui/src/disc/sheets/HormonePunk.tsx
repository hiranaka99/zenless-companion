import * as HormonePunk from '@zenless-companion/zzz/formula/meta/disc/HormonePunk'
import { fieldForBuff, trans } from '../../util'
import { discSheet } from '../components/discSheet'

const key = 'HormonePunk'
const [, ch] = trans('disc', key)
const cond = HormonePunk.conditionals
const buff = HormonePunk.buffs

export default discSheet(key, {
  4: [
    {
      type: 'conditional',
      conditional: {
        label: ch('set4_cond'),
        metadata: cond.entering_combat,
        fields: [fieldForBuff(buff.set4_cond_entering_combat)],
      },
    },
  ],
})
