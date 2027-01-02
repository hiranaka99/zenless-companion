import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { ownBuff, registerHitBuff } from '../../util'
import { discBuffs, registerDisc, sharedDmgTypeBonus } from '../util'

const key: DiscSetKey = 'ShockstarDisco'

const { gate, shown } = discBuffs(key)

const set4_daze_ = gate(0.2)

const sheet = registerDisc(
  key,
  registerHitBuff(
    'set4_basic_dash_dodgeCounter_daze_',
    ownBuff.combat.dazeInc_.add(set4_daze_),
    sharedDmgTypeBonus(
      ownBuff.combat.dazeInc_,
      ['basic', 'dash', 'dodgeCounter'],
      set4_daze_
    ),
    { cond: shown }
  )
)
export default sheet
