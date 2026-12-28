import { Stack } from '@mui/material'
import type { Document } from '@zenless-companion/game-opt/sheet-ui'
import { read } from '@zenless-companion/pando/engine'
import { squadWindswept } from '@zenless-companion/zzz/formula'
import * as Velina from '@zenless-companion/zzz/formula/meta/char/Velina'
import { useTranslation } from 'react-i18next'
import { useZzzCalcContext } from '../hooks'
import { useSheetSettings } from '../hooks/useSheetSettings'
import { trans } from '../util'
import { agentField } from './sheetUtil'
import { VelinaSelect } from './VelinaSelect'
import { AttributionField } from './vortexAttribution'

const [, ch] = trans('char', 'Velina')
const { sheet, name, list } = Velina.conditionals.windAbloom

function WindContributor() {
  const event = useSheetSettings(sheet).value(name)
  return <AttributionField field="windContributor" warn={!!event} />
}

function WindAbloomEvent() {
  const { t } = useTranslation('char_Velina')
  const calc = useZzzCalcContext()
  const event = useSheetSettings(sheet).value(name)
  const teaParty = calc?.compute(
    read(Velina.buffs.ability_windswept_buff_.tag)
  ).val
  return (
    <Stack spacing={1}>
      <VelinaSelect field="windAbloom" value={event}>
        {['off', ...list].map((key, i) => (
          <option
            key={key}
            value={i}
            disabled={key === 'ultimate' && !teaParty}
          >
            {t(`windAbloomOptions.${key}`)}
          </option>
        ))}
      </VelinaSelect>
      {list[event - 1] === 'ultimate' && !teaParty && (
        <span>{t('windAbloomNeedsAbility')}</span>
      )}
      {!!event && !calc?.compute(squadWindswept).val && (
        <span>{t('windAbloomNeedsWindswept')}</span>
      )}
    </Stack>
  )
}

export const windAbloomDocument: Document = {
  type: 'fields',
  fields: [
    { title: ch(name), fieldValue: <WindAbloomEvent /> },
    { title: ch('windContributor'), fieldValue: <WindContributor /> },
    {
      ...agentField(Velina.buffs.windAbloomMultiplier),
      toFixed: 0,
      showZero: false,
    },
    { ...agentField(Velina.buffs.windAbloomShare), showZero: false },
    { ...agentField(Velina.formulas.windAbloomDmg), showZero: false },
  ],
}
