import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import type { DiscRule, ICachedDisc } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import type { DiscAdvice } from '@zenless-companion/zzz/solver/disc-advice'
import {
  DiscStat,
  discMainValue,
  discSubstats,
} from '@zenless-companion/zzz/ui/disc'
import { useDiscAdvice } from '@zenless-companion/zzz/ui/disc-advice'
import { gearCopyNumber } from '@zenless-companion/zzz/util'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'

export function CopyPreview({
  children,
  rule,
}: {
  rule: DiscRule
  children: (disc: ICachedDisc, saved: DiscAdvice) => ReactNode
}) {
  const { t } = useTranslation(['disc', 'discNames_gen'])
  const { database } = useDatabaseContext()
  const { rows } = useDataEntryBase(database.discReviews)
  const [params] = useSearchParams()
  const copyKey = (row: (typeof rows)[number]) =>
    database.discReviews.copyKey(row)
  const [selected, setSelected] = useState(
    () => params.get('copy') ?? (rows[0] && copyKey(rows[0]))
  )
  const row = rows.find((row) => copyKey(row) === selected) ?? rows[0]
  const disc = row && database.discs.get(row.id)
  const advise = useDiscAdvice()
  if (!disc)
    return <p className="text-muted-foreground">{t('rules.emptyPreview')}</p>
  const saved = advise(disc)
  if (!saved.checks.length) return <p>{t('advice.choose')}</p>
  return (
    <section className="min-w-0 space-y-3" aria-label={t('rules.preview')}>
      <h3 className="font-semibold text-heading">{t('rules.preview')}</h3>
      <label className="grid gap-1">
        {t('rules.disc')}
        <select
          className="h-11 w-full min-w-0 rounded-md border border-input bg-background px-2 focus-visible:ring-2 focus-visible:ring-ring md:h-9 pointer-coarse:h-11"
          value={copyKey(row)}
          onChange={(event) => setSelected(event.target.value)}
        >
          {rows.map((item) => {
            const copy = database.discs.get(item.id)
            if (!copy) return null
            const key = copyKey(item)
            return (
              <option key={key} value={key}>
                {t(`discNames_gen:${copy.setKey}`)} ·{' '}
                {t('slotName', { slotKey: copy.slotKey })} ·{' '}
                {t('review.stats', { rank: copy.rarity, level: copy.level })} ·{' '}
                {t('duplicateCopy', {
                  number: gearCopyNumber(item.id),
                })}
              </option>
            )
          })}
        </select>
      </label>
      <div className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
        <strong>
          <DiscStat statKey={disc.mainStatKey} /> {discMainValue(disc)}
        </strong>
        {discSubstats(disc).map(({ key, value }) => (
          <span
            key={key}
            className={
              rule.required.includes(key) || rule.preferred.includes(key)
                ? 'font-semibold text-heading underline decoration-primary underline-offset-4'
                : 'text-muted-foreground'
            }
          >
            <DiscStat statKey={key} /> {value}
          </span>
        ))}
      </div>
      <div aria-live="polite">{children(disc, saved)}</div>
    </section>
  )
}
