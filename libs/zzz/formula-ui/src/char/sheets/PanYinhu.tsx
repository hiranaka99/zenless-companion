import { TagFieldDisplay } from '@zenless-companion/game-opt/sheet-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import * as PanYinhu from '@zenless-companion/zzz/formula/meta/char/PanYinhu'
import dm from '@zenless-companion/zzz/stats/char/PanYinhu'
import { useTranslation } from 'react-i18next'
import { useZzzCalcContext } from '../../hooks/useZzzCalcContext'
import { fieldForBuff, trans } from '../../util'
import { agentLabels, squadMembers } from '../agentOptions'
import { agentField, createBaseSheet } from '../sheetUtil'

const key: CharacterKey = 'PanYinhu'
const [, ch] = trans('char', key)
const cond = PanYinhu.conditionals
const buff = PanYinhu.buffs
const formula = PanYinhu.formulas

function TeammateRecovery() {
  const calc = useZzzCalcContext()
  const { t } = useTranslation(['char_PanYinhu', 'charNames_gen'])
  if (!calc) return null
  const { agentName } = agentLabels(t)
  return squadMembers(calc)
    .filter((member) => member !== key)
    .map((dst) => (
      <TagFieldDisplay
        key={dst}
        field={{
          title: t('teammateRecovery', { agent: agentName(dst) }),
          fieldRef: {
            ...formula.ultimate_healOverTime.tag,
            et: 'display',
            src: key,
            dst,
          },
        }}
      />
    ))
}

const sheet = createBaseSheet(key, dm, {
  perSkillAbility: {
    chain: {
      UltimateAFeastFitForAnEmperor: [
        {
          type: 'fields',
          fields: [
            agentField(formula.ultimate_heal),
            agentField(formula.ultimate_healOverTime),
          ],
          extraRows: <TeammateRecovery />,
        },
      ],
    },
  },
  core: [
    {
      type: 'conditional',
      conditional: {
        label: ch('coreCond'),
        metadata: cond.meridian_flow,
        fields: [fieldForBuff(buff.core_sheerForce)],
      },
    },
  ],
  ability: [
    {
      type: 'conditional',
      conditional: {
        label: ch('abilityCond'),
        metadata: cond.depleted_qi,
        fields: [fieldForBuff(buff.ability_common_dmg_)],
      },
    },
  ],
  m1: [
    {
      type: 'fields',
      fields: [fieldForBuff(buff.m1_common_dmg_)],
    },
  ],
  m4: [
    {
      type: 'fields',
      fields: [agentField(formula.m4_heal)],
    },
  ],
  m6: [
    {
      type: 'fields',
      fields: [
        {
          title: ch('m6_sheerForce'),
          fieldValue: dm.m6.sheerForce * 100,
          unit: '%',
        },
        {
          title: ch('m6_maxSheerForce'),
          fieldValue: dm.m6.max_sheerForce,
        },
      ],
    },
  ],
})

export default sheet
