import {
  useDataEntryBase,
  useDataManagerSize,
} from '@zenless-companion/common/database-ui'
import { useBoolState } from '@zenless-companion/common/react-util'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import {
  useDatabaseContext,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import '@zenless-companion/zzz/i18n/routes'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { DiscInventory } from '@zenless-companion/zzz/ui/disc'
import {
  DiscEditor,
  DiscEditorSnackbarProvider,
} from '@zenless-companion/zzz/ui/disc-editor'
import { GearHeading } from '@zenless-companion/zzz/ui/inventory-grid'
import {
  Activity,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { SelectionBar } from './SelectionBar'

const reviewPath = '/discs?view=review'
const noDiscs: ReadonlySet<string> = new Set()

const Farming = lazy(() =>
  import('./Farming.js').then(({ Farming }) => ({ default: Farming }))
)
const Review = lazy(() =>
  import('./DiscReviewList.js').then(({ Review }) => ({
    default: Review,
  }))
)

const DupModal = lazy(() =>
  import('./DupModal.js').then(({ DupModal }) => ({ default: DupModal }))
)

export default function PageDiscs() {
  const { database } = useDatabaseContext()
  return <DiscViews key={database.dbIndex} />
}

function DiscViews() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const reviewLink = useRef<HTMLAnchorElement>(null)
  const view = params.get('view')
  const inventory = view !== 'farming' && view !== 'review'
  const [disc, setDisc] = useState<Partial<ICachedDisc>>({})
  const [show, onOpen, onClose] = useBoolState()
  const [showDup, onShowDup, onHideDup] = useBoolState(false)
  const { database } = useDatabaseContext()
  const locked = useInventoryLocked()
  const hasDiscs = useDataManagerSize(database.discs) > 0
  const { rows } = useDataEntryBase(database.discReviews)
  const { t } = useTranslation('disc')
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState(noDiscs)
  const onSelect = useCallback((id: string, checked: boolean) => {
    setSelected((old) => {
      if (old.has(id) === checked) return old
      const next = new Set(old)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])
  const selection = useMemo(
    () =>
      selecting
        ? {
            selection: { ids: selected, onSelect },
            selectionBar: (
              <SelectionBar
                selected={selected}
                onReview={() => {
                  database.discReviews.select(selected)
                  reviewLink.current?.focus()
                  navigate(reviewPath)
                }}
                onClear={() => setSelected(noDiscs)}
              />
            ),
          }
        : undefined,
    [selecting, selected, onSelect, database, navigate]
  )
  useEffect(() => {
    database.discReviews.watch()
  }, [database])
  // A new disc can get the ID of a deleted one.
  useEffect(
    () =>
      database.discs.followAny((id, reason) => {
        if (reason === 'remove') onSelect(id, false)
      }),
    [database, onSelect]
  )
  if (locked && show) onClose()
  const onAddNew = useCallback(() => {
    setDisc({})
    onOpen()
  }, [onOpen])
  const onEdit = useCallback(
    (id: string) => {
      const disc = database.discs.get(id)
      if (disc) {
        setDisc(disc)
        onOpen()
      }
    },
    [database.discs, onOpen]
  )

  return (
    <DiscEditorSnackbarProvider>
      <div className="flex flex-col gap-3">
        <Suspense fallback={false}>
          {inventory && !locked && (
            <DiscEditor
              disc={disc}
              allowEmpty
              show={show}
              onClose={onClose}
              onShowForUpload={onOpen}
              cancelEdit={() => setDisc({})}
            />
          )}
        </Suspense>

        <Suspense fallback={false}>
          {inventory && showDup && (
            <DupModal onHide={onHideDup} setDiscToEdit={onEdit} />
          )}
        </Suspense>
        <GearHeading page="discs">
          {inventory && hasDiscs && (
            <>
              <Button
                variant="ghost"
                onClick={onShowDup}
                className="max-md:h-11 pointer-coarse:h-11"
              >
                {t('duplicates')}
              </Button>
              <Button
                variant={selecting ? 'outline' : 'ghost'}
                aria-pressed={selecting}
                onClick={() => {
                  setSelecting(!selecting)
                  setSelected(noDiscs)
                }}
                className="max-md:h-11 pointer-coarse:h-11"
              >
                {t('selection.start')}
              </Button>
              <Button
                disabled={locked}
                onClick={onAddNew}
                className="max-md:h-11 pointer-coarse:h-11"
              >
                {t('addDisc')}
              </Button>
            </>
          )}
        </GearHeading>
        <nav className="flex flex-wrap gap-1" aria-label={t('farming.views')}>
          {(
            [
              ['/discs', t('farming.inventory'), inventory],
              ['/discs?view=farming', t('farming.title'), view === 'farming'],
              [
                reviewPath,
                view === 'farming' && rows.length
                  ? `${t('review.title')} · ${rows.length}`
                  : t('review.title'),
                view === 'review',
              ],
            ] as const
          ).map(([to, label, active]) => (
            <Button
              key={to}
              asChild
              variant={active ? 'secondary' : 'ghost'}
              className="max-md:h-11 pointer-coarse:h-11"
            >
              <Link
                to={to}
                ref={to === reviewPath ? reviewLink : undefined}
                aria-current={active ? 'page' : undefined}
              >
                {label}
              </Link>
            </Button>
          ))}
        </nav>
        <Activity mode={inventory ? 'visible' : 'hidden'}>
          <DiscInventory onAdd={onAddNew} onEdit={onEdit} {...selection} />
        </Activity>
        <Suspense fallback={<Skeleton className="h-24" />}>
          {!inventory && (
            <Review preview={params.get('agent')}>
              {view === 'farming' && <Farming />}
            </Review>
          )}
        </Suspense>
      </div>
    </DiscEditorSnackbarProvider>
  )
}
