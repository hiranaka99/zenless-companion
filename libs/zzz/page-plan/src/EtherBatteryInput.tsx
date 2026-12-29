import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import type { ZzzDatabase } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Input } from '@zenless-companion/zzz/kit/input'
import { Label } from '@zenless-companion/zzz/kit/label'
import { useId, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { etherBatteries, etherCharge } from './batteries'
import { useNumberFormat } from './names'

// Home and Plan share one estimate per open database. Never write it into
// inventory or carry it into a new session.
const choices = new WeakMap<ZzzDatabase, { count: number; stop: () => void }>()
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function choose(database: ZzzDatabase, count: number) {
  const choice = choices.get(database)
  if (!count) {
    choice?.stop()
    choices.delete(database)
  } else if (choice) {
    choice.count = count
  } else {
    // Follow spending even on another page. Charge acquired in game may
    // already be in item 501. Newly earned batteries stay in reserve.
    let before = etherBatteries(database.accountData.get()) ?? 0
    const stop = database.accountData.follow((reason, account) => {
      if (reason !== 'update') return
      const owned = etherBatteries(account) ?? 0
      const spent = before - owned
      before = owned
      if (spent > 0) choose(database, Math.max(0, selection.count - spent))
    })
    const selection = { count, stop }
    choices.set(database, selection)
  }
  for (const listener of listeners) listener()
}

export function useEtherBatteries() {
  const { database } = useDatabaseContext()
  const owned = useDataEntryBase(database.accountData, etherBatteries) ?? 0
  const count = useSyncExternalStore(
    subscribe,
    () => choices.get(database)?.count ?? 0
  )
  return {
    owned,
    count,
    charge: etherCharge(count),
    setCount: (value: number) =>
      choose(database, Math.max(0, Math.min(owned, Math.floor(value)))),
  }
}

export function EtherBatteryInput({
  owned,
  count,
  charge,
  setCount,
}: ReturnType<typeof useEtherBatteries>) {
  const { t } = useTranslation('page_plan')
  const number = useNumberFormat()
  const id = useId()
  if (!owned) return null
  return (
    <div className="my-3 flex max-w-md items-center gap-3">
      <div className="min-w-0 flex-1">
        <Label htmlFor={id} className="text-base text-heading">
          {t('farming.include')}
        </Label>
        <span
          id={`${id}-detail`}
          className="block text-muted-foreground text-sm"
        >
          {t('farming.included', {
            owned: number(owned),
            charge: number(charge),
          })}
        </span>
      </div>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        className="w-20 max-md:h-11"
        aria-describedby={`${id}-detail`}
        min={0}
        max={owned}
        value={count}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setCount(Number(event.target.value))}
      />
    </div>
  )
}
