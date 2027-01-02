import { prod } from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import {
  allBoolConditionals,
  ownBuff,
  percent,
  registerHitBuff,
} from '../../util'
import { discBuffs, registerDisc, sharedDmgTypeBonus } from '../util'

const key: DiscSetKey = 'PolarMetal'

const { gate, shown } = discBuffs(key)

const { freeze_shatter } = allBoolConditionals(key)

const set4_dmg_ = gate(prod(percent(0.2), freeze_shatter.ifOn(2, 1)))

const sheet = registerDisc(
  key,
  registerHitBuff(
    'set4_basic_dash_dmg_',
    ownBuff.combat.common_dmg_.add(set4_dmg_),
    sharedDmgTypeBonus(ownBuff.combat.dmg_, ['basic', 'dash'], set4_dmg_),
    { cond: shown }
  )
)
export default sheet
