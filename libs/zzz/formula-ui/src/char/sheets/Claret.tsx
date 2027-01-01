import type { CharacterKey } from '@zenless-companion/zzz/consts'
import * as Claret from '@zenless-companion/zzz/formula/meta/char/Claret'
import dm from '@zenless-companion/zzz/stats/char/Claret'
import { fieldForBuff, trans } from '../../util'
import { agentField, createBaseSheet } from '../sheetUtil'

const key: CharacterKey = 'Claret'
const [, ch] = trans('char', key)
const cond = Claret.conditionals
const buff = Claret.buffs

const sheet = createBaseSheet(key, dm, {
  core: [
    {
      type: 'fields',
      fields: [fieldForBuff(buff.core_initial_crit_)],
    },
    {
      type: 'conditional',
      conditional: {
        label: ch('crimsonInscription'),
        metadata: cond.crimsonInscription,
        fields: [
          fieldForBuff(buff.core_crit_),
          fieldForBuff(buff.core_gashBuildup_),
        ],
      },
    },
    {
      type: 'conditional',
      conditional: {
        label: ch('retreatHits'),
        metadata: cond.retreatHits,
        fields: [agentField(buff.core_retreat_dmg_)],
      },
    },
    {
      type: 'conditional',
      conditional: {
        label: ch('leapDodge'),
        metadata: cond.leapDodge,
        fields: [agentField(buff.core_leap_dmg_)],
      },
    },
    {
      type: 'conditional',
      conditional: {
        label: ch('subduingAxeDodge'),
        metadata: cond.subduingAxeDodge,
        fields: [agentField(buff.core_subduingAxe_dmg_)],
      },
    },
  ],
  ability: [
    {
      type: 'conditional',
      conditional: {
        label: ch('remnantEdge'),
        metadata: cond.remnantEdge,
        fields: [fieldForBuff(buff.ability_laceration_dmg_)],
      },
    },
  ],
  m1: [
    {
      type: 'conditional',
      conditional: {
        label: ch('lacerationTriggered'),
        metadata: cond.lacerationTriggered,
        fields: [fieldForBuff(buff.m1_gashBuildup_)],
      },
    },
    {
      type: 'fields',
      fields: [fieldForBuff(buff.m1_maim_mult_)],
    },
  ],
  m2: [
    {
      type: 'conditional',
      conditional: {
        label: ch('crimsonInscription'),
        metadata: cond.crimsonInscription,
        fields: [fieldForBuff(buff.m2_electric_resIgn_)],
      },
    },
  ],
  m4: [
    {
      type: 'fields',
      fields: [
        agentField(buff.m4_basic_dmg_),
        fieldForBuff(buff.m4_chain_dmg_),
        fieldForBuff(buff.m4_ult_dmg_),
      ],
    },
  ],
})

export default sheet
