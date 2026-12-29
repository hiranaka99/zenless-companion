import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import {
  combinationLimits,
  type ICachedDisc,
  type LockStrictness,
  readLockStrictness,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Input } from '@zenless-companion/zzz/kit/input'
import { combinationSeconds } from '@zenless-companion/zzz/page-optimize/combinations'
import {
  type DiscAdvice,
  lockPresets,
} from '@zenless-companion/zzz/solver/disc-advice'
import { useDiscAdvice } from '@zenless-companion/zzz/ui/disc-advice'
import { gearCopyNumber } from '@zenless-companion/zzz/util'
import { type ReactNode, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { Advice } from './Advice'

export function LockPreferences() {
  const { t } = useTranslation('disc')
  const { database } = useDatabaseContext()
  const { strictness, combinationLimit } = useDataEntryBase(
    database.discFarming
  )
  const [editing, setEditing] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const preset = typeof strictness === 'string' ? strictness : 'custom'
  const criteria =
    typeof strictness === 'string' ? lockPresets[strictness] : strictness
  function close() {
    setEditing(false)
    button.current?.focus()
  }
  return (
    <div className={editing ? 'w-full space-y-3 text-sm' : 'text-sm'}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button
          ref={button}
          variant="outline"
          aria-expanded={editing}
          className="max-md:h-11 pointer-coarse:h-11"
          onClick={() => setEditing(!editing)}
        >
          {t('strictness.edit')}
        </Button>
        <p className="text-muted-foreground">
          {t('strictness.summary', {
            name: t(`strictness.${preset}`),
            chance: criteria.chance,
          })}
        </p>
      </div>
      {editing && (
        <Editor
          saved={strictness}
          savedLimit={combinationLimit}
          close={close}
        />
      )}
    </div>
  )
}

function Editor({
  saved,
  savedLimit,
  close,
}: {
  savedLimit: number
  saved: LockStrictness
  close: () => void
}) {
  const { database } = useDatabaseContext()
  const { t } = useTranslation('disc')
  const [limit, setLimit] = useState(savedLimit)
  const chanceId = useId()
  const usefulId = useId()
  const [mode, setMode] = useState<keyof typeof lockPresets | 'custom'>(
    typeof saved === 'string' ? saved : 'custom'
  )
  const initial = typeof saved === 'string' ? lockPresets[saved] : saved
  const [chance, setChance] = useState(String(initial.chance))
  const [useful, setUseful] = useState(String(initial.useful))
  const [otherSets, setOtherSets] = useState(initial.otherSets)
  const draft =
    mode === 'custom'
      ? readLockStrictness({
          chance: Number(chance),
          useful: useful === '' ? undefined : Number(useful),
          otherSets,
        })
      : mode
  return (
    <div className="grid gap-4 border-y py-4 lg:grid-cols-2">
      <div className="space-y-2">
        <fieldset>
          <legend className="font-semibold text-heading">
            {t('strictness.title')}
          </legend>
          {(['generous', 'balanced', 'strict'] as const).map((key) => (
            <label
              key={key}
              className="flex min-h-11 cursor-pointer items-center gap-2"
            >
              <input
                type="radio"
                name="strictness"
                className="size-4 shrink-0 accent-primary"
                checked={mode === key}
                onChange={() => setMode(key)}
              />
              <span>
                <strong>{t(`strictness.${key}`)}</strong>{' '}
                {t(
                  key === 'generous'
                    ? 'strictness.generousCutoffs'
                    : 'strictness.cutoffs',
                  {
                    chance: lockPresets[key].chance,
                    count: lockPresets[key].useful,
                  }
                )}
              </span>
            </label>
          ))}
          <label className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
            <input
              type="radio"
              name="strictness"
              className="size-4 accent-primary"
              checked={mode === 'custom'}
              onChange={() => setMode('custom')}
            />
            {t('strictness.custom')}
          </label>
        </fieldset>
        {mode === 'custom' && (
          <div className="grid gap-2 sm:grid-cols-2">
            <label htmlFor={chanceId} className="grid content-end gap-1">
              {t('strictness.chance')}
              <Input
                id={chanceId}
                type="number"
                min={1}
                max={100}
                required
                className="max-md:h-11 pointer-coarse:h-11"
                value={chance}
                onChange={(event) => setChance(event.target.value)}
              />
            </label>
            <label htmlFor={usefulId} className="grid content-end gap-1">
              {t('strictness.useful')}
              <Input
                id={usefulId}
                type="number"
                min={0}
                max={4}
                required
                className="max-md:h-11 pointer-coarse:h-11"
                value={useful}
                onChange={(event) => setUseful(event.target.value)}
              />
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 sm:col-span-2">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-primary"
                checked={otherSets}
                onChange={(event) => setOtherSets(event.target.checked)}
              />
              {t('strictness.otherSets')}
            </label>
            {!draft && (
              <p className="text-destructive sm:col-span-2" role="alert">
                {t('strictness.invalid')}
              </p>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <label className="flex flex-wrap items-center gap-2">
            {t('combinations.limit')}
            <select
              className="h-11 rounded-md border border-input bg-background px-2 md:h-9 pointer-coarse:h-11"
              value={limit}
              onChange={(event) => setLimit(Number(event.target.value))}
            >
              {combinationLimits.map((n) => (
                <option value={n} key={n}>
                  {n || t('combinations.manual')}
                </option>
              ))}
            </select>
          </label>
          <p className="text-muted-foreground">
            {t('combinations.timeLimit', { seconds: combinationSeconds })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={!draft}
            className="max-md:h-11 pointer-coarse:h-11"
            onClick={() => {
              database.discFarming.set({
                strictness: draft,
                combinationLimit: limit,
              })
              close()
            }}
          >
            {t('strictness.save')}
          </Button>
          <Button
            variant="ghost"
            className="max-md:h-11 pointer-coarse:h-11"
            onClick={close}
          >
            {t('strictness.cancel')}
          </Button>
        </div>
      </div>
      <CopyPreview>
        {(disc) => draft && <Advice disc={disc} preference={draft} />}
      </CopyPreview>
    </div>
  )
}

export function CopyPreview({
  children,
}: {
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
  if (!disc) return <p>{t('review.empty')}</p>
  const saved = advise(disc)
  if (!saved.checks.length) return <p>{t('advice.choose')}</p>
  const verdict =
    saved.verdict === 'lock' && !saved.pendingLock
      ? 'confirmed'
      : (saved.verdict ?? 'incomplete')
  return (
    <section className="min-w-0 space-y-3" aria-label={t('strictness.preview')}>
      <h3 className="font-semibold text-heading">{t('strictness.preview')}</h3>
      <label className="grid gap-1">
        {t('strictness.disc')}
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
      <p>{t('strictness.current', { verdict: t(`advice.${verdict}`) })}</p>
      <div aria-live="polite">{children(disc, saved)}</div>
    </section>
  )
}
