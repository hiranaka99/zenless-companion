import {
  allDiscSlotKeys,
  type DiscSlotKey,
} from '@zenless-companion/zzz/consts'
import type { ICachedDisc, ICachedWengine } from '@zenless-companion/zzz/db'
import {
  OptConfigContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { focusSearchControls } from '../optimizeSections'
import { Notice } from './Notice'

/** Exact counts have up to 15 digits, which nobody can compare. */
export const compactCount = (count: number) =>
  // The units are English words, like the rest of the page.
  count.toLocaleString('en', {
    notation: 'compact',
    maximumFractionDigits: count < 1e3 ? 0 : 1,
  })

/** From this size, searches were 44 to 82% done after 25 s on 16 threads. */
const LONG_SEARCH = 1e12

/**
 * Rainbow builds without a 4p rule leave every combination open. That is the
 * one setting that turns a search of seconds into one of minutes or more.
 */
export function LongSearchWarning({
  wengines,
  discsBySlot,
}: {
  wengines: readonly ICachedWengine[]
  discsBySlot: Record<DiscSlotKey, ICachedDisc[]>
}) {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const { optConfigId, optConfig } = useContext(OptConfigContext)
  if (!optConfig.allowRainbow || optConfig.setFilter4.length) return null
  const total = allDiscSlotKeys.reduce(
    (count, slot) => count * discsBySlot[slot].length,
    wengines.length
  )
  if (total < LONG_SEARCH) return null
  return (
    <Notice
      action={
        <Button
          variant="outline"
          className="h-11 md:h-9"
          onClick={() => {
            database.optConfigs.set(optConfigId, { allowRainbow: false })
            focusSearchControls()
          }}
        >
          {t('longSearchFix')}
        </Button>
      }
    >
      {t('longSearch', { count: wengines.length, total: compactCount(total) })}
    </Notice>
  )
}
