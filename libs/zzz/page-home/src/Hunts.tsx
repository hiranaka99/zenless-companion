import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { allServerKeys, type ServerKey } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { getDateTimeFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Checkbox } from '@zenless-companion/zzz/kit/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@zenless-companion/zzz/kit/select'
import { weeklyFights } from '@zenless-companion/zzz/page-plan/today'
import { useTranslation } from 'react-i18next'
import { likelyServer, nextWeeklyReset } from './facts'

const fights = Array.from({ length: weeklyFights }, (_, i) => i + 1)

/** The player ticks off the fights, as the game doesn't report them. */
export function Hunts({
  done,
  now,
}: {
  /** Undefined if they were never ticked. */
  done: number | undefined
  now: number
}) {
  const { t, i18n } = useTranslation('page_home')
  const { database } = useDatabaseContext()
  const chosen = useDataEntryBase(database.dbMeta, (meta) => meta.server)
  const server = chosen ?? likelyServer(-new Date().getTimezoneOffset())
  const resetsAt = nextWeeklyReset(server, now)
  const setServer = (server: ServerKey) =>
    database.dbMeta.trackHunts({
      server,
      ...(done !== undefined && {
        hunts: { done, resetsAt: nextWeeklyReset(server, now) },
      }),
    })
  const reset = getDateTimeFormat(i18n.language, {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(resetsAt * 1000)
  return (
    <section
      aria-label={t('facts.hunts')}
      className="mt-3 flex max-w-md items-center gap-x-4"
    >
      <div className="min-w-0 flex-1">
        <div className="text-heading">{t('facts.hunts')}</div>
        <div className="text-muted-foreground text-sm">
          {done === undefined
            ? t('facts.huntsUnknown')
            : t('facts.huntsLeft', {
                left: Math.max(weeklyFights - done, 0),
                count: weeklyFights,
              })}{' '}
          <span className="inline-flex max-w-full flex-wrap gap-x-1.5 whitespace-nowrap">
            {t('facts.huntsReset', { time: reset })}
            <Select value={server} onValueChange={setServer}>
              <SelectTrigger
                size="sm"
                aria-label={t('facts.server')}
                // The area around it makes it easier to hit on a phone.
                className="relative gap-0.5 rounded-sm border-none p-0 shadow-none after:absolute after:-inset-x-2 after:-inset-y-3 data-[size=sm]:h-auto dark:bg-transparent dark:hover:bg-transparent"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {allServerKeys.map((key) => (
                  <SelectItem key={key} value={key}>
                    {t(`facts.servers.${key}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </span>
        </div>
      </div>
      <div className="flex shrink-0 gap-5 py-2 pr-2.5">
        {fights.map((fight) => (
          <Checkbox
            key={fight}
            // The area around the box makes it easier to hit.
            className="relative size-6 after:absolute after:-inset-2.5"
            aria-label={t('facts.huntsFight', { number: fight })}
            checked={fight <= (done ?? 0)}
            onCheckedChange={(checked) =>
              database.dbMeta.trackHunts({
                hunts: { done: checked ? fight : fight - 1, resetsAt },
              })
            }
          />
        ))}
      </div>
    </section>
  )
}
