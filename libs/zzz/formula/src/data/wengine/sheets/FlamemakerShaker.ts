import { cmpGE, min, prod, subscript } from '@zenless-companion/pando/engine'
import type { WengineKey } from '@zenless-companion/zzz/consts'
import dm from '@zenless-companion/zzz/stats/wengine/FlamemakerShaker'
import {
  allBoolConditionals,
  allNumConditionals,
  own,
  ownBuff,
} from '../../util'
import { registerWengine, wengineBuffs } from '../util'

const key: WengineKey = 'FlamemakerShaker'
const { phase } = own.wengine
const { buff, gate } = wengineBuffs(key)

const { offField } = allBoolConditionals(key)
const { exSpecialAssistHits } = allNumConditionals(key, true, 0, dm.stacks)

// Off the field a trigger gives two stacks instead of one, up to the same maximum.
// https://git.mero.moe/dimbreath/ZenlessData/src/commit/c0d035bd99029bf7006a36a10859075ce461cb07/Data/JsonBytes/NewAbility/WeaponAbility/Weapon_Ability_14117.json
const stacks = min(prod(exSpecialAssistHits, offField.ifOn(2, 1)), dm.stacks)

const sheet = registerWengine(
  key,

  buff(
    'enerRegen',
    ownBuff.combat.enerRegen.add(
      gate(offField.ifOn(subscript(phase, dm.enerRegen)))
    )
  ),
  buff(
    'common_dmg_',
    ownBuff.combat.common_dmg_.add(
      gate(prod(stacks, subscript(phase, dm.common_dmg_)))
    )
  ),
  buff(
    'anomProf',
    ownBuff.combat.anomProf.add(
      gate(cmpGE(stacks, dm.stackThreshold, subscript(phase, dm.anomProf)))
    )
  )
)
export default sheet
