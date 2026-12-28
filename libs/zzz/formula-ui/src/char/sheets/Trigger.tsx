import type { CharacterKey } from '@zenless-companion/zzz/consts'
import * as Trigger from '@zenless-companion/zzz/formula/meta/char/Trigger'
import dm from '@zenless-companion/zzz/stats/char/Trigger'
import { fieldForBuff, trans } from '../../util'
import { agentField, createBaseSheet } from '../sheetUtil'

const key: CharacterKey = 'Trigger'
const [, ch] = trans('char', key)
const cond = Trigger.conditionals
const buff = Trigger.buffs
const formula = Trigger.formulas

const sheet = createBaseSheet(key, dm, {
  core: [
    {
      type: 'conditional',
      conditional: {
        label: ch('coreCond'),
        metadata: cond.aftershock_hit,
        fields: [
          fieldForBuff(buff.core_stun_),
          fieldForBuff(buff.core_unstun_),
        ],
      },
    },
  ],
  ability: [
    {
      type: 'fields',
      fields: [
        agentField(buff.ability_aftershock_dazeInc_, 'ability_dazeInc_'),
      ],
    },
  ],
  m1: [
    {
      type: 'fields',
      fields: [fieldForBuff(buff.m1_stun_), fieldForBuff(buff.m1_unstun_)],
    },
  ],
  m2: [
    {
      type: 'conditional',
      conditional: {
        label: ch('m2Cond'),
        metadata: cond.hunters_gaze,
        fields: [fieldForBuff(buff.m2_crit_dmg_)],
      },
    },
  ],
  m4: [
    {
      type: 'fields',
      fields: [
        agentField(formula.m4_disconnect_dmg),
        agentField(formula.m4_disconnect_daze),
      ],
    },
  ],
  m6: [
    {
      type: 'fields',
      fields: [
        agentField(formula.m6_armor_break_rounds_dmg),
        agentField(buff.m6_armor_break_rounds_dmg_),
      ],
    },
  ],
})

export default sheet
