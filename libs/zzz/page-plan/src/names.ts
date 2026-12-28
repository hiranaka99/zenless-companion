import {
  type ItemRank,
  upgradeItems,
} from '@zenless-companion/zzz/stats/upgrades'
import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { allExpKeys, type ExpKey, largestExpItem } from './costs'

export const isExp = (id: string): id is ExpKey =>
  (allExpKeys as readonly string[]).includes(id)

export function useNumberFormat() {
  const { i18n } = useTranslation('page_plan')
  return useMemo(() => {
    const format = new Intl.NumberFormat(i18n.language)
    return (value: number) => format.format(value)
  }, [i18n.language])
}

export function useMaterialName() {
  const { t } = useTranslation('page_plan')
  return useCallback(
    (id: string) =>
      isExp(id)
        ? t(`materials.${id}`)
        : (upgradeItems[id]?.name ?? t('materials.unknown', { id })),
    [t]
  )
}

export function materialRank(id: string): ItemRank | undefined {
  return upgradeItems[isExp(id) ? largestExpItem[id].id : id]?.rank
}
