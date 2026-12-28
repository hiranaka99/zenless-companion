import { cmpGE } from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import {
  allBoolConditionals,
  own,
  percent,
  registerBuff,
  teamBuff,
} from '../../util'
import { entriesForDisc, registerDisc } from '../util'

const key: DiscSetKey = 'SwingJazz'

const discCount = own.common.count.sheet(key)
const showCond4Set = cmpGE(discCount, 4, 'infer', '')

const { chain_or_ult } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  entriesForDisc(key),

  registerBuff(
    'set4_cond_chain_or_ult',
    teamBuff.combat.common_dmg_.addOnce(
      key,
      cmpGE(discCount, 4, chain_or_ult.ifOn(percent(0.15)))
    ),
    showCond4Set
  )
)
export default sheet
