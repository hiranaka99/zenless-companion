import type { BangbooKey, CharacterKey } from '@zenless-companion/zzz/consts'
import type { NamedSquad } from '@zenless-companion/zzz/db'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

/** What Agents, Bangboo and squads are called. */
export function useNames() {
  const { t, i18n } = useTranslation([
    'page_squads',
    'charNames_gen',
    'bangbooNames_gen',
  ])
  return useMemo(() => {
    const and = getListFormat(i18n.language, { type: 'conjunction' })
    const agent = (key: CharacterKey) => t(`charNames_gen:${key}`)
    const bangboo = (key: BangbooKey) => t(`bangbooNames_gen:${key}`)
    const list = (names: string[]) => and.format(names)
    return {
      agent,
      bangboo,
      list,
      /** A squad without a name goes by its Agents. */
      squad: ({ name, agents }: Pick<NamedSquad, 'name' | 'agents'>) =>
        name || list(agents.map(agent)) || t('squad.unnamed'),
    }
  }, [t, i18n.language])
}
