import type { BangbooKey } from '@zenless-companion/zzz/consts'
import * as PomPom from '@zenless-companion/zzz/formula/meta/bangboo/PomPom'
import { fieldForBuff } from '../../util'
import { bangbooSkill } from '../components'
import type { BangbooUISheet } from '../consts'

const key: BangbooKey = 'PomPom'
const buff = PomPom.buffs

const sheet: BangbooUISheet = {
  additionalAbility: bangbooSkill(key, 'additionalAbility', [
    { type: 'fields', fields: [fieldForBuff(buff.indep_dmg_)] },
  ]),
}

export default sheet
