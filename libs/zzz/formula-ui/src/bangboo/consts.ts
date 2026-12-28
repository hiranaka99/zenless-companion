import type { UISheet } from '@zenless-companion/game-opt/sheet-ui'
import type { BangbooSkillKey } from '@zenless-companion/zzz/consts'

/** Only has the skills with an effect that the app calculates. */
export type BangbooUISheet = UISheet<BangbooSkillKey>
