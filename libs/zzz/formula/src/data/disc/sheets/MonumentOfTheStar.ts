import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { ownBuff, percent } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'MonumentOfTheStar'

const { buff, gate } = discBuffs(key)

const sheet = registerDisc(
  key,
  buff('set4_crit_', ownBuff.combat.crit_.add(gate(percent(0.12)))),
  buff(
    'set4_fire_sharp_defIgn_',
    ownBuff.combat.sharp_defIgn_.fire.add(gate(percent(0.2)))
  )
)
export default sheet
