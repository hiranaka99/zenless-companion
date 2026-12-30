import type { CharacterKey } from '@zenless-companion/zzz/consts'
import * as YeShunguang from '@zenless-companion/zzz/formula/meta/char/YeShunguang'
import dm from '@zenless-companion/zzz/stats/char/YeShunguang'
import { fieldForBuff, trans } from '../../util'
import { agentField, createBaseSheet } from '../sheetUtil'

const key: CharacterKey = 'YeShunguang'
const buff = YeShunguang.buffs
const [, ch] = trans('char', key)

const sheet = createBaseSheet(key, dm, {
  core: [
    {
      type: 'conditional',
      conditional: {
        label: ch('verdictEntry'),
        metadata: YeShunguang.conditionals.verdictEntry,
        fields: [],
      },
    },
    {
      type: 'conditional',
      conditional: {
        label: ch('outsideVerdict'),
        metadata: YeShunguang.conditionals.outsideVerdict,
        fields: [],
      },
    },
    {
      type: 'fields',
      fields: [
        fieldForBuff(buff.core_crit_),
        fieldForBuff(buff.core_common_dmg_),
        agentField(buff.core_veilVulnerabilityCap_),
      ],
    },
  ],
  m1: [
    {
      type: 'fields',
      fields: [
        fieldForBuff(buff.m1_common_dmg_),
        fieldForBuff(buff.m1_defIgn_),
      ],
    },
  ],
  m2: [
    {
      type: 'fields',
      fields: [
        agentField(buff.m2_exSpecial_defIgn_),
        agentField(buff.m2_ult_defIgn_),
      ],
    },
  ],
  m4: [
    {
      type: 'fields',
      fields: [agentField(buff.core_veilVulnerabilityCap_)],
    },
  ],
  m6: [
    {
      type: 'fields',
      fields: [agentField(buff.m6_lastHit_addlMult_)],
    },
  ],
})

export default sheet
