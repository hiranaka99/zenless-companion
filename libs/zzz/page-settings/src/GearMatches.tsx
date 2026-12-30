import { getUnitStr } from '@zenless-companion/common/util'
import type {
  ICachedDisc,
  LiveDisc,
  LiveImportChoices,
  LiveImportPreview,
  LiveSnapshot,
  LiveWengine,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  RadioGroup,
  RadioGroupItem,
} from '@zenless-companion/zzz/kit/radio-group'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import { joinLabels } from '@zenless-companion/zzz/ui/components'
import { actionStyle } from '@zenless-companion/zzz/ui/settings'
import { cn } from 'cn'
import { type ReactNode, useId, useMemo, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'

const pageSize = 10
// Radix has no option with an empty value. IDs of items start with "zzz_".
const separate = 'separate'

export function GearMatches({
  snapshot,
  review,
  choices,
  onChange,
}: {
  snapshot: LiveSnapshot
  review: LiveImportPreview
  choices: LiveImportChoices
  onChange: (choices: LiveImportChoices) => void
}) {
  const { database } = useDatabaseContext()
  const [page, setPage] = useState(1)
  const { t } = useTranslation([
    'page_settings',
    'discNames_gen',
    'wengineNames_gen',
    'charNames_gen',
    'statKey_gen',
  ])
  const used = new Set(Object.values(choices))
  const rows = review.conflicts
  const items = useMemo(
    () =>
      new Map(
        [...snapshot.discs, ...snapshot.wengines].map((item) => [item.id, item])
      ),
    [snapshot]
  )
  function stat(key: string) {
    return (
      <StatLabel statKey={key}>
        {t(`statKey_gen:${key}`)}
        {getUnitStr(key)}
      </StatLabel>
    )
  }
  type Gear = LiveDisc | LiveWengine | ICachedDisc
  /** What an item shares with all its candidates. */
  function identify(item: Gear) {
    return 'setKey' in item ? (
      <Trans
        t={t}
        i18nKey="liveImport.disc"
        values={{
          name: t(`discNames_gen:${item.setKey}`),
          slot: item.slotKey,
          rarity: item.rarity,
        }}
        components={{ main: stat(item.mainStatKey) }}
      />
    ) : (
      t(`wengineNames_gen:${item.key}`)
    )
  }
  function describe(item: Gear) {
    const details =
      'setKey' in item ? (
        <Trans
          t={t}
          i18nKey="liveImport.discDetails"
          values={{ level: item.level }}
          components={{
            stats: (
              <>
                {joinLabels(
                  item.substats.map((s) => (
                    <span key={s.key} className="inline-block max-w-full">
                      {stat(s.key)} ×{s.upgrades}
                    </span>
                  )),
                  ', '
                )}
              </>
            ),
          }}
        />
      ) : (
        t('liveImport.engineDetails', {
          level: item.level,
          phase: item.phase,
          modification: item.modification,
        })
      )
    const parts = [
      details,
      item.location
        ? t(`charNames_gen:${item.location}`)
        : t('liveImport.inventory'),
      item.id,
    ]
    if (item.lock !== undefined)
      parts.push(t(item.lock ? 'liveImport.locked' : 'liveImport.unlocked'))
    if ('trash' in item && item.trash !== undefined)
      parts.push(t(item.trash ? 'liveImport.trash' : 'liveImport.kept'))
    return joinLabels(parts)
  }

  const pages = Math.ceil(rows.length / pageSize)

  return (
    <div className="flex flex-col gap-4">
      <p>{t('liveImport.resolve')}</p>
      {!review.ready && rows.length > 1 && (
        <Button
          variant="outline"
          className={cn('self-start', actionStyle)}
          onClick={() => {
            const remaining = rows.filter(
              ({ id }) => !Object.hasOwn(choices, id)
            )
            onChange({
              ...choices,
              ...Object.fromEntries(remaining.map(({ id }) => [id, null])),
            })
          }}
        >
          {t('liveImport.separateRemaining')}
        </Button>
      )}
      <div>
        {rows
          .slice((page - 1) * pageSize, page * pageSize)
          .map(({ id, candidates }) => {
            const localId = choices[id]
            const item = items.get(id)!
            const manager =
              'setKey' in item ? database.discs : database.wengines
            return (
              <div key={id} className="flex flex-col gap-2 border-t py-4">
                <p id={id} className="font-semibold">
                  {identify(item)} · {describe(item)}
                </p>
                <RadioGroup
                  aria-labelledby={id}
                  className="gap-0"
                  value={localId === null ? separate : (localId ?? '')}
                  onValueChange={(value) =>
                    onChange({
                      ...choices,
                      [id]: value === separate ? null : value,
                    })
                  }
                >
                  {candidates.map((candidate) => {
                    const local = manager.get(candidate)
                    return (
                      local && (
                        <Choice
                          key={candidate}
                          value={candidate}
                          disabled={
                            candidate !== localId && used.has(candidate)
                          }
                        >
                          {describe(local)}
                        </Choice>
                      )
                    )
                  })}
                  <Choice value={separate}>{t('liveImport.separate')}</Choice>
                </RadioGroup>
              </div>
            )
          })}
      </div>
      {pages > 1 && (
        <nav
          aria-label={t('liveImport.pages')}
          className="flex items-center gap-3 border-t pt-4"
        >
          <Button
            variant="outline"
            className={actionStyle}
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            {t('liveImport.previousPage')}
          </Button>
          <span aria-live="polite">
            {t('liveImport.page', { page, pages })}
          </span>
          <Button
            variant="outline"
            className={actionStyle}
            disabled={page === pages}
            onClick={() => setPage(page + 1)}
          >
            {t('liveImport.nextPage')}
          </Button>
        </nav>
      )}
    </div>
  )
}

function Choice({
  value,
  disabled = false,
  children,
}: {
  value: string
  disabled?: boolean
  children: ReactNode
}) {
  const id = useId()
  return (
    <label
      htmlFor={id}
      className={cn(
        'flex gap-3 py-1.5 max-md:min-h-11',
        disabled ? 'opacity-50' : 'cursor-pointer'
      )}
    >
      <RadioGroupItem
        id={id}
        value={value}
        disabled={disabled}
        className="mt-1"
      />
      <span className="wrap-anywhere min-w-0">{children}</span>
    </label>
  )
}
