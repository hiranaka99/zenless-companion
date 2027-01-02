import { prod } from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allNumConditionals, percent, teamBuff } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'AstralVoice'
const { astral } = allNumConditionals(key, true, 0, 3)

const { buff, gate } = discBuffs(key)

const sheet = registerDisc(
  key,
  buff(
    'set4_team_dmg_',
    teamBuff.combat.common_dmg_.addOnce(key, gate(prod(astral, percent(0.08))))
  )
)
export default sheet
