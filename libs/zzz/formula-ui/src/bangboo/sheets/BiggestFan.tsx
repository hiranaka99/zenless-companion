import type { BangbooKey } from '@zenless-companion/zzz/consts'
import * as BiggestFan from '@zenless-companion/zzz/formula/meta/bangboo/BiggestFan'
import { fieldForBuff, trans } from '../../util'
import { BangbooSkillWrapper } from '../components'
import type { BangbooUISheet } from '../consts'

const key: BangbooKey = 'BiggestFan'
const [chg] = trans('bangboo', key)
const buff = BiggestFan.buffs

const sheet: BangbooUISheet = {
  additionalAbility: {
    title: chg('additionalAbility.name'),
    documents: [
      {
        type: 'text',
        text: (
          <BangbooSkillWrapper skillKey="additionalAbility">
            {(level) => chg(`additionalAbility.descs.${level - 1}`)}
          </BangbooSkillWrapper>
        ),
      },
      { type: 'fields', fields: [fieldForBuff(buff.atk)] },
    ],
  },
}

export default sheet
