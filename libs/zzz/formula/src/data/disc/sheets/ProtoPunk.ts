import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allBoolConditionals, percent, teamBuff } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'ProtoPunk'

const { buff, gate } = discBuffs(key)

const { def_assist_or_evasive_assist } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  // "All squad members deal 15% increased DMG", ZZZ 3.4:
  // https://github.com/genshin-optimizer/zzz-hakushin-data/blob/c89ce79abd9abf83c8e90df0a22bbc9ca4df860f/equipment/31900.json#L5
  // https://git.mero.moe/dimbreath/ZenlessData/src/commit/eb8d56d0fb7ad00a3b4cfc3fbf8dd95fcc2c6f8e/Data/JsonBytes/NewAbility/SuitAbility/Suit_Ability_50431900.json#L52-L71
  buff(
    'set4_cond_def_assist_or_evasive_assist_dmg_',
    teamBuff.combat.common_dmg_.addOnce(
      key,
      gate(def_assist_or_evasive_assist.ifOn(percent(0.15)))
    )
  )
)
export default sheet
