import { cmpEq, prod } from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allNumConditionals, ownBuff, percent } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'YunkuiTales'

const { buff, gate } = discBuffs(key)

const { uponLaunchExSpecialChainOrUlt } = allNumConditionals(key, true, 0, 3)

const sheet = registerDisc(
  key,
  buff(
    'set4_crit_',
    ownBuff.combat.crit_.add(
      gate(prod(uponLaunchExSpecialChainOrUlt, percent(0.04)))
    )
  ),
  // The wearer only, ZZZ 3.4:
  // https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/equipment/33100.json#L5
  // https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/Data/_unsorted/Suit_Ability_50433100.json#L40-L68
  buff(
    'set4_sheer_dmg_',
    ownBuff.combat.sheer_dmg_.add(
      gate(cmpEq(uponLaunchExSpecialChainOrUlt, 3, percent(0.1)))
    )
  )
)
export default sheet
