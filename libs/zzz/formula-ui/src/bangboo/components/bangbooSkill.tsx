import type {
  Document,
  UISheetElement,
} from '@zenless-companion/game-opt/sheet-ui'
import type { BangbooKey, BangbooSkillKey } from '@zenless-companion/zzz/consts'
import { own } from '@zenless-companion/zzz/formula'
import { trans } from '../../util'

/** One skill of a Bangboo: its text at the current level, then `documents` */
export function bangbooSkill(
  key: BangbooKey,
  skillKey: BangbooSkillKey,
  documents: Document[]
): UISheetElement {
  const [chg] = trans('bangboo', key)
  return {
    title: chg(`${skillKey}.name`),
    documents: [
      {
        type: 'text',
        text: (calc) =>
          chg(
            `${skillKey}.descs.${(calc.compute(own.bangboo[skillKey]).val || 1) - 1}`
          ),
      },
      ...documents,
    ],
  }
}
