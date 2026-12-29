import { getNumberFormat } from '@zenless-companion/zzz/i18n/formatters'
import { upgradeItems } from '@zenless-companion/zzz/stats/upgrades'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { allExpKeys, type ExpKey } from './costs'

export const isExp = (id: string): id is ExpKey =>
  (allExpKeys as readonly string[]).includes(id)

export function useNumberFormat() {
  const { i18n } = useTranslation('page_plan')
  return getNumberFormat(i18n.language).format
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
