import { TagContext } from '@zenless-companion/game-opt/formula-ui'
import {
  ConditionalValuesContext,
  NumberField,
} from '@zenless-companion/game-opt/sheet-ui'
import { read } from '@zenless-companion/pando/engine'
import { defaultTeam } from '@zenless-companion/zzz/db'
import { useTeam } from '@zenless-companion/zzz/db-ui'
import * as JoyauDore from '@zenless-companion/zzz/formula/meta/wengine/JoyauDore'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useSetConditionals,
  useSetupOwner,
  useSquadConditionals,
  useZzzCalcContext,
} from '../../hooks'
import { teamBuffControl } from '../../teammate/teamBuffDocuments'
import { fieldForBuff, trans } from '../../util'
import { wengineSheet } from '../components'

const key = 'JoyauDore'
const [, ch] = trans('wengine', key)
const cond = JoyauDore.conditionals
const buff = JoyauDore.buffs

function BuildupCoverage() {
  const calc = useZzzCalcContext()
  const { src } = useContext(TagContext)
  const stacks = useContext(ConditionalValuesContext).find(
    (c) =>
      c.sheet === key &&
      c.condKey === cond.windExSpecialUsed.name &&
      c.src === src
  )
  // Check the wearer's own bonus before duplicate squad AP is suppressed.
  // A teammate card normally targets the main Agent.
  if (
    stacks?.condValue !== cond.windExSpecialUsed.max ||
    !calc?.compute(read({ ...buff.cond_vortex_windswept_buff_.tag, dst: src }))
      .val
  )
    return null
  return <ContributorShares />
}

function ContributorShares() {
  const { t } = useTranslation('equipment')
  // The card scopes its conditionals to the wearer. These belong to each
  // contributor, so read and edit those of the whole squad.
  const main = useSetupOwner()!
  const team = useTeam(main) ?? defaultTeam(main)
  const conditionals = useSquadConditionals(main)
  const set = useSetConditionals(main)
  const { sheet, name: condKey } = cond.buildupMissed
  return (
    <div className="flex flex-col gap-2">
      {team.teammates.map(({ characterKey: member }) => {
        const setting = { sheet, condKey, src: member, dst: null }
        const missedShare =
          conditionals.find(
            (c) =>
              c.sheet === setting.sheet &&
              c.condKey === setting.condKey &&
              c.src === setting.src &&
              c.dst === setting.dst
          )?.condValue ?? 0
        const label = t('wengine_JoyauDore.buildupCoverage', {
          agent: t(`charNames_gen:${member}`, { defaultValue: member }),
        })
        return (
          <div key={member} className="flex items-center justify-between gap-3">
            <span>{label}</span>
            <NumberField
              float
              className="w-24 shrink-0"
              min={0}
              max={100}
              aria-label={label}
              end={<span className="pr-2.5 text-muted-foreground">%</span>}
              value={Number((100 - missedShare * 100).toFixed(8))}
              onChange={(percent) =>
                set([{ ...setting, condValue: (100 - percent) / 100 }])
              }
            />
          </div>
        )
      })}
    </div>
  )
}

export default wengineSheet(key, [
  {
    type: 'fields',
    fields: [fieldForBuff(buff.passive_anomProf)],
  },
  {
    type: 'conditional',
    conditional: {
      label: ch('cond_windExSpecialUsed'),
      metadata: cond.windExSpecialUsed,
      fields: [
        {
          title: ch('cond_vortex_windswept_buff_'),
          fieldRef: buff.cond_vortex_windswept_buff_.tag,
        },
        fieldForBuff(buff.cond_anomProf),
        teamBuffControl(buff.cond_anomProf.tag, <BuildupCoverage />),
      ],
    },
  },
])
