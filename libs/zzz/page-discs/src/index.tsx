import { useDataManagerSize } from '@zenless-companion/common/database-ui'
import { useBoolState } from '@zenless-companion/common/react-util'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import {
  useDatabaseContext,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import '@zenless-companion/zzz/i18n/routes'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@zenless-companion/zzz/kit/tabs'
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
import { useSearchParams } from 'react-router-dom'
import { DiscReviewList } from './DiscReviewList'
import { SelectionBar } from './SelectionBar'

const noDiscs: ReadonlySet<string> = new Set()

const DupModal = lazy(() =>
  import('./DupModal.js').then(({ DupModal }) => ({ default: DupModal }))
)

export default function PageDiscs() {
  const { database } = useDatabaseContext()
  return <DiscViews key={database.dbIndex} />
}

function DiscViews() {
  const [params, setParams] = useSearchParams()
  const reviewing = params.get('view') === 'review'
  const reviewTab = useRef<HTMLButtonElement>(null)
  const [disc, setDisc] = useState<Partial<ICachedDisc>>({})
  const [show, onOpen, onClose] = useBoolState()
  const [showDup, onShowDup, onHideDup] = useBoolState(false)
  const { database } = useDatabaseContext()
  const locked = useInventoryLocked()
  const hasDiscs = useDataManagerSize(database.discs) > 0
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
                  reviewTab.current?.focus()
                }}
                onClear={() => setSelected(noDiscs)}
              />
            ),
          }
        : undefined,
    [selecting, selected, onSelect, database]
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
      <Tabs
        value={reviewing ? 'review' : 'inventory'}
        onValueChange={(view) =>
          setParams(view === 'inventory' ? {} : { view })
        }
        className="gap-3"
      >
        <Suspense fallback={false}>
          {!locked && (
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
          {showDup && <DupModal onHide={onHideDup} setDiscToEdit={onEdit} />}
        </Suspense>
        <GearHeading page="discs">
          {hasDiscs && !reviewing && (
            <>
              <Button
                variant="ghost"
                onClick={onShowDup}
                className="pointer-coarse:h-11"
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
                className="pointer-coarse:h-11"
              >
                {t('selection.start')}
              </Button>
              <Button
                disabled={locked}
                onClick={onAddNew}
                className="pointer-coarse:h-11"
              >
                {t('addDisc')}
              </Button>
            </>
          )}
        </GearHeading>
        <TabsList
          aria-label={t('gear.discs')}
          variant="line"
          className="group-data-[orientation=horizontal]/tabs:h-11"
        >
          <TabsTrigger value="inventory">{t('review.inventory')}</TabsTrigger>
          <TabsTrigger value="review" ref={reviewTab}>
            {t('review.title')}
          </TabsTrigger>
        </TabsList>
        <Activity mode={reviewing ? 'hidden' : 'visible'}>
          <TabsContent value="inventory" forceMount>
            <DiscInventory onAdd={onAddNew} onEdit={onEdit} {...selection} />
          </TabsContent>
        </Activity>
        <TabsContent value="review">
          <DiscReviewList />
        </TabsContent>
      </Tabs>
    </DiscEditorSnackbarProvider>
  )
}
