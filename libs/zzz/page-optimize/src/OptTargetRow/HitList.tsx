import {
  correctTargetName,
  type FormulaRef,
  maxTargetHits,
  maxTargetNameLength,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { isDamageRef } from '@zenless-companion/zzz/formula/persistence'
import {
  useResolvedOptTarget,
  useSetupOwner,
} from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Input } from '@zenless-companion/zzz/kit/input'
import { Label } from '@zenless-companion/zzz/kit/label'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { PlusIcon } from 'lucide-react'
import {
  Suspense,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { HelpDetails } from '../HelpDetails'
import { PickerBody, PickerDialog } from '../PickerDialog'
import { useDraft } from '../useDraft'
import { HitRow, type RowControl } from './HitRow'
import { TargetPicker } from './TargetPicker'
import {
  TargetDraftContext,
  useEditHits,
  useHitIssues,
  useTargetName,
} from './useTargetHits'

/** What gets the focus once the edit shows. The first one that it can go to. */
type NextFocus = { index: number; controls: RowControl[] } | 'add'

/** Lets the player combine hits, each with a count and a Stunned state. */
export function HitList({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { t } = useTranslation('page_optimize')
  const [adding, setAdding] = useState(false)
  const nextFocus = useRef<NextFocus>(undefined)
  function stopAdding() {
    setAdding(false)
    nextFocus.current = 'add'
  }
  return (
    <PickerDialog
      open={open}
      onClose={onClose}
      title={t('hitList.title')}
      closeLabel={t('hitList.close')}
      onEscape={adding ? stopAdding : onClose}
      onExited={() => setAdding(false)}
    >
      {open && (
        <HitEditor
          adding={adding}
          setAdding={setAdding}
          nextFocus={nextFocus}
          stopAdding={stopAdding}
          onClose={onClose}
        />
      )}
    </PickerDialog>
  )
}

function HitEditor({
  adding,
  setAdding,
  nextFocus,
  stopAdding,
  onClose,
}: {
  adding: boolean
  setAdding: (adding: boolean) => void
  nextFocus: React.RefObject<NextFocus | undefined>
  stopAdding: () => void
  onClose: () => void
}) {
  const { t } = useTranslation('page_optimize')
  const { hits, several } = useResolvedOptTarget()
  const { issues } = useHitIssues()
  const edit = useEditHits()
  const draft = useContext(TargetDraftContext)
  const reasonId = useId()
  const [message, setMessage] = useState('')
  const list = useRef<HTMLOListElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const next = nextFocus.current
    if (!next) return
    nextFocus.current = undefined
    if (next === 'add') {
      addButton.current?.focus()
      return
    }
    const row = list.current?.children[next.index]
    const controls = next.controls.map((control) =>
      row?.querySelector<HTMLElement>(`[data-control="${control}"]:enabled`)
    )
    ;(controls.find(Boolean) ?? addButton.current)?.focus()
  })

  const [first] = hits
  const reason =
    first?.ref && !isDamageRef(first.ref)
      ? t('hitList.firstNotDamage')
      : hits.length >= maxTargetHits
        ? t('hitList.full', { max: maxTargetHits })
        : undefined

  function add(ref: FormulaRef) {
    setAdding(false)
    if (!edit((hits) => [...hits, { ref, count: 1 }])) {
      nextFocus.current = 'add'
      return
    }
    nextFocus.current = { index: hits.length, controls: ['count'] }
    setMessage(t('hitList.added', { number: hits.length + 1 }))
  }
  function move(index: number, to: number) {
    const moved = edit((hits) => {
      const rest = hits.filter((_, i) => i !== index)
      return [...rest.slice(0, to), hits[index], ...rest.slice(to)]
    })
    if (!moved) return
    nextFocus.current = {
      index: to,
      controls: to < index ? ['up', 'down'] : ['down', 'up'],
    }
    setMessage(t('hitList.moved', { number: to + 1, total: hits.length }))
  }
  function remove(index: number) {
    if (!edit((hits) => hits.filter((_, i) => i !== index))) return
    nextFocus.current = {
      index: Math.min(index, hits.length - 2),
      controls: ['remove'],
    }
    setMessage(t('hitList.removed', { number: index + 1 }))
  }

  return (
    <>
      <PickerBody className="space-y-4">
        <HelpDetails title={t('hitList.howItWorks')}>
          <p>{t('hitList.help')}</p>
          <p>{t('severalHitsSlower')}</p>
        </HelpDetails>
        {several && <NameField />}
        <ol ref={list} aria-label={t('hitList.hits')}>
          {hits.map((hit, i) => (
            <HitRow
              key={i}
              hit={hit}
              index={i}
              last={i === hits.length - 1}
              issue={issues[i]}
              onMove={(to) => move(i, to)}
              onRemove={() => remove(i)}
            />
          ))}
        </ol>
        {adding ? (
          // biome-ignore lint/a11y/useSemanticElements: It has no fields of its own to group
          <div
            role="group"
            aria-label={t('hitList.addHit')}
            className="space-y-3"
          >
            <p className="text-muted-foreground text-sm">
              {t('hitList.damageOnly')}
            </p>
            <Suspense fallback={<Skeleton className="h-16" />}>
              <TargetPicker
                damageOnly
                readOnlySetup={!!draft}
                listClassName="max-h-[40dvh]"
                onSelect={add}
              />
            </Suspense>
            <Button variant="outline" onClick={stopAdding} className="h-11">
              {t('cancel')}
            </Button>
          </div>
        ) : (
          <Button
            ref={addButton}
            variant="outline"
            disabled={!!reason}
            aria-describedby={reason && reasonId}
            onClick={() => {
              setMessage('')
              setAdding(true)
            }}
            className="h-11"
          >
            <PlusIcon />
            {t('hitList.addHit')}
          </Button>
        )}
        {/* Stays mounted, so that a new reason is announced */}
        <p id={reasonId} aria-live="polite" className="text-sm empty:hidden">
          {reason}
        </p>
        <div role="status" className="sr-only">
          {message}
        </div>
      </PickerBody>
      <div className="flex shrink-0 justify-end border-t px-4 py-3 sm:px-6">
        <Button onClick={onClose} className="h-11">
          {t('hitList.done')}
        </Button>
      </div>
    </>
  )
}

/** An empty name removes it. */
function NameField() {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const key = useSetupOwner()!
  const target = useContext(TargetDraftContext)
  const draft = useDraft(
    useTargetName() ?? '',
    (text) => text.trim(),
    (name) => {
      if (!target) {
        database.teams.setTargetName(key, name)
        return
      }
      const [first, ...others] = target.team.frames
      target.onChange({
        ...target.team,
        frames: [{ ...first, description: correctTargetName(name) }, ...others],
      })
    }
  )
  const id = useId()
  return (
    <div>
      <Label htmlFor={id} className="mb-1.5 font-normal">
        {t('hitList.name')}
      </Label>
      <Input
        {...draft}
        id={id}
        maxLength={maxTargetNameLength}
        autoComplete="off"
        className="h-11"
      />
    </div>
  )
}
