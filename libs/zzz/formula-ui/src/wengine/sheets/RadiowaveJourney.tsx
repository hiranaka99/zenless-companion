import * as RadiowaveJourney from '@zenless-companion/zzz/formula/meta/wengine/RadiowaveJourney'
import dm from '@zenless-companion/zzz/stats/wengine/RadiowaveJourney'
import { durationField, fieldForBuff, st } from '../../util'
import { wengineSheet } from '../components'

const key = 'RadiowaveJourney'
const cond = RadiowaveJourney.conditionals
const buff = RadiowaveJourney.buffs

export default wengineSheet(key, [
  {
    type: 'conditional',
    conditional: {
      metadata: cond.launchingChainOrUlt,
      label: st('uponLaunch.2', {
        val1: '$t(skills.chain)',
        val2: '$t(skills.ult)',
      }),
      fields: [
        fieldForBuff(buff.launchingChainOrUlt_sheerForce),
        durationField(dm.duration),
      ],
    },
  },
])
