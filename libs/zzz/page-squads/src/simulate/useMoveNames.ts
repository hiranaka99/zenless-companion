import { i18n } from '@zenless-companion/zzz/i18n'
import type { Move } from '@zenless-companion/zzz/simulation'
import { useTranslation } from 'react-i18next'

const skills = ['basic', 'dodge', 'special', 'chain', 'assist'] as const

/** The skill that a recorded name starts with, if the game still has it */
function skillOf(agent: string, recorded: string) {
  const texts: Partial<Record<string, Record<string, unknown>>> =
    i18n.getResourceBundle('en', `char_${agent}_gen`) ?? {}
  return skills
    .flatMap((type) => Object.keys(texts[type] ?? {}))
    .filter((key) => recorded.startsWith(key))
    .sort((a, b) => b.length - a.length)[0]
}

/** What the game calls the moves of these Agents */
export function useMoveNames(agents: readonly string[]) {
  const { t } = useTranslation('page_simulate')
  const { t: game } = useTranslation(agents.map((key) => `char_${key}_gen`))
  return ({ id, row, kind }: Move): string => {
    const [agent, recorded] = id.split('.')
    const skill = row?.replace(/_\d+$/, '') ?? skillOf(agent, recorded)
    const name =
      skill &&
      game(
        skills.map((type) => `char_${agent}_gen:${type}.${skill}.name`),
        { defaultValue: '' }
      )
    if (name) return name
    if (kind) return t(`kinds.${kind}`)
    return recorded.replace(/([a-z\d])([A-Z])/g, '$1 $2')
  }
}
export type MoveNames = ReturnType<typeof useMoveNames>
