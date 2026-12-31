import type { Move } from '@zenless-companion/zzz/simulation'
import { useTranslation } from 'react-i18next'
import { skillOf, skillTypes } from './skills'

/** What the game calls the moves of these Agents */
export function useMoveNames(agents: readonly string[], includeHit = false) {
  const { t } = useTranslation('page_simulate')
  const { t: game } = useTranslation(agents.map((key) => `char_${key}_gen`))
  return (move: Move): string => {
    const { id, row, kind } = move
    const [agent, recorded] = id.split('.')
    const skill = skillOf(move)?.key
    const name =
      skill &&
      game(
        skillTypes.map((type) => `char_${agent}_gen:${type}.${skill}.name`),
        { defaultValue: '' }
      )
    if (name && includeHit) {
      // The move may be unavailable for just one hit of an otherwise usable skill.
      const index = row?.match(/_(\d+)$/)?.[1]
      const hit =
        index &&
        game(
          skillTypes.map(
            (type) => `char_${agent}_gen:${type}.${skill}.params.${index}`
          ),
          { defaultValue: '' }
        ).trim()
      if (hit && hit !== name) return t('gaps.hit', { name, hit })
    }
    if (name) return name
    if (kind) return t(`kinds.${kind}`)
    return recorded.replace(/([a-z\d])([A-Z])/g, '$1 $2')
  }
}
export type MoveNames = ReturnType<typeof useMoveNames>
