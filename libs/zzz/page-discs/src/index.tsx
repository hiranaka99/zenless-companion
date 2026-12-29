import { useDataManagerSize } from '@zenless-companion/common/database-ui'
import { useBoolState } from '@zenless-companion/common/react-util'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import {
  useDatabaseContext,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import '@zenless-companion/zzz/i18n/routes'
import { Button } from '@zenless-companion/zzz/kit/button'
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
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { Farming } from './Farming'
import { SelectionBar } from './SelectionBar'

const noDiscs: ReadonlySet<string> = new Set()

const DupModal = lazy(() =>
  import('./DupModal.js').then(({ DupModal }) => ({ default: DupModal }))
)

export default function PageDiscs() {
  const [params] = useSearchParams()
  const farming = params.get('view') === 'farming'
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
                onClear={() => setSelected(noDiscs)}
              />
            ),
          }
        : undefined,
    [selecting, selected, onSelect]
  )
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
          {!farming && !locked && (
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
          {!farming && showDup && (
            <DupModal onHide={onHideDup} setDiscToEdit={onEdit} />
          )}
        </Suspense>
        <GearHeading page="discs">
          {!farming && hasDiscs && (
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
        <nav className="flex flex-wrap gap-1" aria-label={t('farming.views')}>
          <Button
            asChild
            variant={farming ? 'ghost' : 'secondary'}
            className="pointer-coarse:h-11"
          >
            <Link to="/discs" aria-current={!farming ? 'page' : undefined}>
              {t('farming.inventory')}
            </Link>
          </Button>
          <Button
            asChild
            variant={farming ? 'secondary' : 'ghost'}
            className="pointer-coarse:h-11"
          >
            <Link
              to="/discs?view=farming"
              aria-current={farming ? 'page' : undefined}
            >
              {t('farming.title')}
            </Link>
          </Button>
        </nav>
        <Activity mode={farming ? 'hidden' : 'visible'}>
          <DiscInventory onAdd={onAddNew} onEdit={onEdit} {...selection} />
        </Activity>
        {farming && <Farming />}
      </div>
    </DiscEditorSnackbarProvider>
  )
}
