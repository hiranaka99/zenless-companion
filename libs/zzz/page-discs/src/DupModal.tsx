import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import type { ICachedDisc } from '@zenless-companion/zzz/db'
import {
  useDatabaseContext,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import { joinLabels } from '@zenless-companion/zzz/ui/components'
import {
  DiscRowActions,
  DiscRowFace,
  DiscRowTooltip,
  DiscStat,
  discSubstats,
  useDiscInventoryLabels,
  useDiscMove,
} from '@zenless-companion/zzz/ui/disc'
import {
  inventoryGap as gap,
  InventorySurface,
  inventoryCells,
} from '@zenless-companion/zzz/ui/inventory-grid'
import { cn } from 'cn'
import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { DiscListModal } from './DiscListModal'

export function DupModal({
  setDiscToEdit,
  onHide,
}: {
  setDiscToEdit: (id: string) => void
  onHide: () => void
}) {
  const { t } = useTranslation('disc')
  return (
    <DiscListModal
      title={t('showDupes')}
      onClose={onHide}
      className="sm:max-w-3xl"
    >
      <DupContent setDiscToEdit={setDiscToEdit} />
    </DiscListModal>
  )
}

// A long list only mounts what is near the window, so it needs these heights
// before anything is on the page.
const faceHeight = 216
const copyHeight = 48
/** Three lines of substats and bottom padding on a phone. */
const ownStatsHeight = 58
const overscan = 480

const substatsKey = ({ substats }: ICachedDisc) => JSON.stringify(substats)

/** The most complete copy stands for the group. */
function groupFace(copies: readonly ICachedDisc[]) {
  return copies.reduce((face, copy) =>
    copy.substats.length > face.substats.length ? copy : face
  )
}

function DupContent({
  setDiscToEdit,
}: {
  setDiscToEdit: (id: string) => void
}) {
  const { t } = useTranslation('disc')
  const { database } = useDatabaseContext()
  const { moveDisc, moveNotice } = useDiscMove()
  const labels = useDiscInventoryLabels()
  const locked = useInventoryLocked()
  const discs = database.discs
  const dupList = useSyncExternalStore(
    useCallback((notify) => discs.followStore(notify), [discs]),
    () => discs.duplicateCopyIds
  )
  // An edit can change a copy without changing its group.
  const allDiscs = useDataManagerValues(discs)
  const [focusedId, setFocusedId] = useState<string>()
  const [viewport, setViewport] = useState({ top: 0, height: 800, wide: false })
  const { wide, height } = viewport
  const layout = useMemo(() => {
    const byId = new Map(allDiscs.map((disc) => [disc.id, disc]))
    let total = 0
    const positions = new Map<string, number>()
    const groups = dupList.map((ids) => {
      const copies = ids.flatMap((id) => byId.get(id) ?? [])
      const face = groupFace(copies)
      const shared = substatsKey(face)
      const rowHeight = copies.some((copy) => substatsKey(copy) !== shared)
        ? copyHeight + ownStatsHeight
        : copyHeight
      const listHeight = copies.length * rowHeight
      const top = total
      const offset = positions.size
      for (const id of ids) positions.set(id, positions.size)
      total +=
        (wide ? Math.max(faceHeight, listHeight) : faceHeight + listHeight) +
        gap
      return { copies, face, shared, rowHeight, top, bottom: total, offset }
    })
    return { groups, total, positions }
  }, [dupList, allDiscs, wide])

  // Short lists scroll with the dialog and size themselves.
  const windowed = layout.positions.size > 24
  const scroller = useCallback((node: HTMLElement | null) => {
    if (!node) return
    const resize = () =>
      setViewport({
        top: node.scrollTop,
        height: node.clientHeight || window.innerHeight,
        wide: node.clientWidth >= 608,
      })
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const focused = focusedId ? layout.positions.get(focusedId) : undefined
  const top = Math.min(viewport.top, Math.max(0, layout.total - height))
  const start = windowed ? top - overscan : 0
  const end = windowed ? top + height + overscan : Number.POSITIVE_INFINITY

  return (
    <>
      {dupList.length ? (
        <section
          ref={scroller}
          aria-label={t('showDupes')}
          className={
            windowed
              ? 'max-h-[calc(100dvh-11rem)] overflow-y-auto [overflow-anchor:none]'
              : undefined
          }
          onScroll={(event) => {
            const step = overscan / 2
            const top = Math.floor(event.currentTarget.scrollTop / step) * step
            setViewport((prev) => (prev.top === top ? prev : { ...prev, top }))
          }}
        >
          <InventorySurface tooltip={DiscRowTooltip}>
            <div
              style={
                windowed
                  ? { position: 'relative', height: layout.total }
                  : { display: 'grid', gap }
              }
            >
              {layout.groups.map((group) => {
                const { copies, face, shared, rowHeight, top, bottom } = group
                const focus =
                  focused === undefined ? undefined : focused - group.offset
                const pinned =
                  focus !== undefined && focus >= -1 && focus <= copies.length
                if (!pinned && (bottom < start || top > end)) return null
                const listTop = wide ? top : top + faceHeight
                const cells = inventoryCells(
                  copies.length,
                  1,
                  Math.floor((start - listTop) / rowHeight),
                  Math.ceil((end - listTop) / rowHeight),
                  pinned ? focus : undefined
                )
                return (
                  <section
                    key={copies[0].id}
                    className={cn(
                      'w-full rounded-lg bg-card text-card-foreground',
                      wide && 'grid grid-cols-2'
                    )}
                    style={
                      windowed
                        ? {
                            position: 'absolute',
                            top,
                            height: bottom - top - gap,
                          }
                        : undefined
                    }
                  >
                    <h3 className="sr-only">
                      {t('duplicateGroup', {
                        set: labels.names[face.setKey],
                        slot: labels.slots[face.slotKey],
                        count: copies.length,
                      })}
                    </h3>
                    {/* biome-ignore lint/a11y/noStaticElementInteractions: keeps the focused group on the page. */}
                    <div
                      onFocus={() => setFocusedId(copies[0].id)}
                      className={cn('p-3', wide && 'sticky top-0 self-start')}
                      style={windowed ? { height: faceHeight } : undefined}
                    >
                      <DiscRowFace
                        disc={face}
                        labels={labels}
                        meta={t('duplicateCopies', { count: copies.length })}
                      />
                    </div>
                    <ol
                      className="px-3"
                      style={{
                        display: 'grid',
                        alignContent: 'start',
                        gridAutoRows: windowed ? rowHeight : undefined,
                      }}
                    >
                      {cells.map(({ index, gridRow }) => {
                        const disc = copies[index]
                        return (
                          <li
                            key={disc.id}
                            onFocus={() => setFocusedId(disc.id)}
                            style={{ gridRow }}
                            className={cn(
                              'min-w-0 border-t',
                              wide && index === 0 && 'border-transparent'
                            )}
                            aria-posinset={index + 1}
                            aria-setsize={copies.length}
                          >
                            <div className="flex h-12 items-center gap-1">
                              <h4 className="w-16 shrink-0 text-muted-foreground text-sm">
                                {t('duplicateCopy', { number: index + 1 })}
                              </h4>
                              <DiscRowActions
                                disc={disc}
                                locked={locked}
                                labels={labels}
                                onMove={moveDisc}
                                onEdit={setDiscToEdit}
                              />
                            </div>
                            {substatsKey(disc) !== shared && (
                              <p className="pb-1 text-[0.8125rem] text-muted-foreground leading-[1.125rem]">
                                {disc.substats.length
                                  ? joinLabels(
                                      discSubstats(disc).map(
                                        ({ key, value }) => (
                                          <span key={key}>
                                            <DiscStat statKey={key} /> {value}
                                          </span>
                                        )
                                      )
                                    )
                                  : '–'}
                              </p>
                            )}
                          </li>
                        )
                      })}
                    </ol>
                  </section>
                )
              })}
            </div>
          </InventorySurface>
        </section>
      ) : (
        <p>{t('noDupAlert')}</p>
      )}
      {moveNotice}
    </>
  )
}
