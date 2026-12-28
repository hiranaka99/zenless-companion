import type { BangbooKey } from '@zenless-companion/zzz/consts'
import { getBangbooStat } from '../../../bangboo'

const key: BangbooKey = 'Snap'
const { activeSkillParams } = getBangbooStat(key)

const dm = {
  activeSkill: {
    common_dmg_: activeSkillParams[0],
  },
} as const

export default dm
