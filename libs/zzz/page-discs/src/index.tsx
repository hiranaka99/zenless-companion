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
import {
  InventoryHeading,
  inventoryState,
  PageNavigation,
} from '@zenless-companion/zzz/ui/inventory-grid'
import { discView } from '@zenless-companion/zzz/util'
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
import { useNavigate, useSearchParams } from 'react-router-dom'
import { SelectionBar } from './SelectionBar'

const reviewPath = '/discs?view=review'
const useSelecting = inventoryState(false)
const useSelected = inventoryState<ReadonlyMap<string, symbol>>(new Map())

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
  const view = discView(params)
  const inventory = view === 'discs'
  const focusReview = useRef(false)
  useEffect(() => {
    if (view === 'review' && focusReview.current) reviewLink.current?.focus()
    focusReview.current = false
  }, [view])
  const [disc, setDisc] = useState<Partial<ICachedDisc>>({})
  const [show, onOpen, onClose] = useBoolState()
  const [showDup, onShowDup, onHideDup] = useBoolState(false)
  const { database } = useDatabaseContext()
  const locked = useInventoryLocked()
  const hasDiscs = useDataManagerSize(database.discs) > 0
  const { rows } = useDataEntryBase(database.discReviews)
  const { t } = useTranslation(['disc', 'header'])
  const [selecting, setSelecting] = useSelecting()
  const [copies, setSelected] = useSelected()
  // A tab can be unmounted while another page deletes or replaces a disc.
  const selected = useMemo(() => {
    const ids = new Set<string>()
    for (const [id, identity] of copies) {
      if (database.discs.get(id) && database.discs.identity(id) === identity)
        ids.add(id)
    }
    return ids
  }, [copies, database])
  const onSelect = useCallback(
    (id: string, checked: boolean) => {
      setSelected((old) => {
        if (!checked && !old.has(id)) return old
        const next = new Map(old)
        if (checked) next.set(id, database.discs.identity(id))
        else next.delete(id)
        return next
      })
    },
    [database, setSelected]
  )
  const selection = useMemo(
    () =>
      selecting
        ? {
            selection: { ids: selected, onSelect },
            selectionBar: (
              hidden: number,
              showing: boolean,
              toggle: () => void
            ) => (
              <SelectionBar
                hidden={hidden}
                showing={showing}
                toggle={toggle}
                selected={selected}
                onReview={() => {
                  database.discReviews.select(selected)
                  focusReview.current = true
                  navigate(reviewPath)
                }}
                onClear={() => setSelected(new Map())}
              />
            ),
          }
        : undefined,
    [selecting, selected, onSelect, database, navigate, setSelected]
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
        {inventory ? (
          <InventoryHeading page="discs">
            {hasDiscs && (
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
                  onClick={() => setSelecting(!selecting)}
                  className="max-md:h-11 pointer-coarse:h-11"
                >
                  {t(selecting ? 'selection.done' : 'selection.start')}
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
          </InventoryHeading>
        ) : (
          <PageNavigation
            stackOnPhone
            title={t('header:tabs.liveFarming')}
            links={[
              {
                to: '/discs?view=farming',
                label: t('header:tabs.farming'),
                current: view === 'farming',
              },
              {
                to: reviewPath,
                label:
                  view === 'farming' && rows.length
                    ? `${t('header:tabs.review')} · ${rows.length}`
                    : t('header:tabs.review'),
                current: view === 'review',
                ref: reviewLink,
              },
            ]}
          />
        )}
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
