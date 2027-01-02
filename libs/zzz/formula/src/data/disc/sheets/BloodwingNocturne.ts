import { cmpEq, cmpGE } from '@zenless-companion/pando/engine'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import {
  allBoolConditionals,
  own,
  ownBuff,
  percent,
  teamBuff,
} from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'BloodwingNocturne'

const { buff, gate } = discBuffs(key)

const { launchExSpecialOrChain } = allBoolConditionals(key)

const sheet = registerDisc(
  key,
  buff('set4_crit_dmg_', ownBuff.combat.crit_dmg_.add(gate(percent(0.3)))),
  buff('set4_dazeInc_', ownBuff.combat.dazeInc_.add(gate(percent(0.05)))),

  buff(
    'set4_team_launchExSpecialOrChain_sharp_dmg_',
    // Only one instance of this effect can exist in the same squad
    teamBuff.combat.sharp_dmg_.addOnce(
      key,
      gate(
        cmpEq(
          own.char.specialty,
          'stun',
          launchExSpecialOrChain.ifOn(
            cmpGE(own.final.crit_, percent(0.5), percent(0.08))
          )
        )
      )
    )
  )
)
export default sheet
