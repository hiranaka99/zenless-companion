import type { SlotSummary } from '@zenless-companion/zzz/db'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { useTranslation } from 'react-i18next'

type Counts = Omit<SlotSummary, 'accountId' | 'name' | 'lastEdit'>

/** Says what a database holds, such as "30 Agents, 288 Drive Discs". */
export function useContents() {
  const { t, i18n } = useTranslation('page_settings')
  return (counts: Counts) => {
    const parts = [
      ['chars', counts.numChar],
      ['discs', counts.numDiscs],
      ['wengines', counts.numWengines],
      ['bangboo', counts.numBangboo],
      ['items', counts.numItems],
      ['pulls', counts.numPulls],
      ['squads', counts.numSquads],
      ['plans', counts.numPlans],
      ['watchedAgents', counts.numWatchedAgents],
      ['goals', counts.numGoals],
    ] as const
    return getListFormat(i18n.resolvedLanguage, { type: 'unit' }).format(
      parts
        .filter(([, count]) => count)
        .map(([key, count]) => t(`contents.${key}`, { count }))
    )
  }
}

export function formatDate(time: number) {
  return new Date(time).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}
