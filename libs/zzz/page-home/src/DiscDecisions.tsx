import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { discMaxLevel } from '@zenless-companion/zzz/consts'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { CombinationProvider } from '@zenless-companion/zzz/page-optimize/combinations'
import { UpgradeChance, upgradeOdds } from '@zenless-companion/zzz/ui/disc'
import { gearCopyNumber } from '@zenless-companion/zzz/util'
import '@zenless-companion/zzz/i18n/routes'
import {
  type DiscAdvice,
  discActions,
  pendingDiscActions,
} from '@zenless-companion/zzz/solver/disc-advice'
import {
  DiscAdviceProvider,
  useDiscAdvice,
} from '@zenless-companion/zzz/ui/disc-advice'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { textLink } from './styles'

export function DiscDecisions() {
  return (
    <DiscAdviceProvider>
      <CombinationProvider>
        <Summary />
      </CombinationProvider>
    </DiscAdviceProvider>
  )
}

function Summary() {
  const { database } = useDatabaseContext()
  const { rows } = useDataEntryBase(database.discReviews)
  const advise = useDiscAdvice()
  const { t } = useTranslation('disc')
  const [focused, setFocused] = useState<string>()
  const pending = rows.flatMap((row) => {
    const disc = database.discs.get(row.id)
    if (!disc) return []
    const advice = advise(disc)
    const actions = pendingDiscActions(disc, advice)
    return actions.length
      ? [{ disc, advice, copy: database.discReviews.copyKey(row), actions }]
      : []
  })
  if (!pending.length) return null
  const priority = (item: (typeof pending)[number]) =>
    discActions.indexOf(item.actions[0])
  pending.sort((a, b) => priority(a) - priority(b))
  // Don't unmount a keyboard user's link when a new drop moves it down.
  const shown = pending.slice(0, 3)
  const active = focused && pending.find((item) => item.copy === focused)
  if (active && !shown.includes(active)) shown[shown.length - 1] = active
  return (
    <section
      aria-label={t('queue.title')}
      className="mt-6 border-t pt-2 text-sm tabular-nums"
    >
      <details open>
        <summary className="cursor-pointer py-3 font-semibold text-base text-heading">
          {t('queue.title')}
        </summary>
        <div className="flex flex-wrap gap-x-4">
          {discActions.map((action) => {
            const count = pending.filter((item) =>
              item.actions.includes(action)
            ).length
            return (
              count > 0 && (
                <Link
                  key={action}
                  className={textLink}
                  to={`/discs?view=review&filter=${action}`}
                >
                  {t(`queue.${action}`, { count })}
                </Link>
              )
            )
          })}
        </div>
        <ul className="mt-2">
          {shown.map(({ disc, advice, copy }) => (
            <li key={copy} className="border-t">
              <Link
                className="block rounded-sm py-2 hover:bg-accent"
                onFocus={() => setFocused(copy)}
                onBlur={() => setFocused(undefined)}
                to={`/discs?view=review&copy=${copy}`}
              >
                <Copy disc={disc} advice={advice} />
              </Link>
            </li>
          ))}
        </ul>
        <Link
          className={`inline-flex items-center min-h-11 ${textLink}`}
          to="/discs?view=review"
        >
          {t('queue.review')}
        </Link>
      </details>
    </section>
  )
}

function Copy({
  disc,
  advice: { primary, checks, verdict, pendingLock },
}: {
  disc: ICachedDisc
  advice: DiscAdvice
}) {
  const { t } = useTranslation(['disc', 'discNames_gen', 'charNames_gen'])
  const check = primary ?? checks.find((item) => !item.complete) ?? checks[0]
  const { setKey, slotKey, rarity, level, id } = disc
  const odds = upgradeOdds(primary?.comparison.upgrade)
  return (
    <>
      <span className="font-semibold text-primary underline underline-offset-4">
        {t(`discNames_gen:${setKey}`)} · {t('slotName', { slotKey })} ·{' '}
        {level < discMaxLevel[rarity] ? (
          t('review.stats', { rank: rarity, level })
        ) : (
          <>
            {t('review.rank', { rank: rarity })}
            <span className="sr-only">
              {' '}
              · {t('review.discLevel', { level })}
            </span>
          </>
        )}{' '}
        · {t('duplicateCopy', { number: gearCopyNumber(id) })}
      </span>
      <span className="block">
        {t(`charNames_gen:${check.agent}`)} ·{' '}
        {t(
          verdict === 'lock' && !pendingLock
            ? 'advice.confirmed'
            : `advice.${verdict ?? 'incomplete'}`
        )}
      </span>
      {odds && <UpgradeChance odds={odds} />}
    </>
  )
}
