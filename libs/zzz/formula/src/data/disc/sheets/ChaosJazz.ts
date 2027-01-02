import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { allBoolConditionals, own, percent, registerHitBuff } from '../../util'
import { discBuffs, registerDisc } from '../util'

const key: DiscSetKey = 'ChaosJazz'

const { buff, gate, shown } = discBuffs(key)

const { while_off_field } = allBoolConditionals(key)

const off_field_dmg_ = gate(while_off_field.ifOn(percent(0.2)))

const sheet = registerDisc(
  key,
  buff('set4_passive_fire_dmg_', own.combat.dmg_.fire.add(gate(percent(0.15)))),
  buff(
    'set4_passive_electric_dmg_',
    own.combat.dmg_.electric.add(gate(percent(0.15)))
  ),
  // The off-field bonus applies to EX Special Attacks, not regular ones
  // (HakushinData equipment/31800.json `Desc4`)
  registerHitBuff(
    'set4_off_field_exSpecial_assist_dmg_',
    own.combat.common_dmg_.add(off_field_dmg_),
    [
      ...own.combat.dmg_.addWithDmgType('exSpecial', off_field_dmg_),
      ...own.combat.dmg_.addWithSkillType('assistSkill', off_field_dmg_),
    ],
    { cond: shown }
  )
)
export default sheet
