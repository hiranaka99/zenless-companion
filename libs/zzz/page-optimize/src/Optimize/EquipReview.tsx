import type {
  BuildEquipPlan,
  Equipment,
  SwapProgress,
} from '@zenless-companion/zzz/db'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@zenless-companion/zzz/kit/dialog'
import { CompactDiscCard } from '@zenless-companion/zzz/ui/disc'
import { useGearMoves } from '@zenless-companion/zzz/ui/gear-move'
import { CompactWengineCard } from '@zenless-companion/zzz/ui/wengine'
import { cn } from 'cn'
import type { TFunction } from 'i18next'
import { CheckIcon, TriangleAlertIcon } from 'lucide-react'
import { type ReactNode, type RefObject, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { slotNames } from './savedBuildName'
import { useDialogFocus } from './useDialogFocus'

/** Describes the search that builds came from, if its inputs changed since. */
export type PreviousSearch = string

/** The dialog with the swaps of a build, to confirm or to make in the game. */
export function EquipReview({
  title,
  onClose,
  first,
  actions,
  children,
}: {
  title: string
  onClose: () => void
  /** The harmless action, which gets the focus. */
  first: RefObject<HTMLButtonElement | null>
  actions: ReactNode
  children: ReactNode
}) {
  const focus = useDialogFocus(first)
  // It would cover the buttons, and its Undo could change what is reviewed.
  const { dismiss: dismissMove } = useGearMoves()
  useEffect(() => dismissMove(), [dismissMove])
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 p-0 sm:max-w-3xl"
        {...focus}
      >
        <DialogTitle className="px-4 pt-5 pb-3 font-display font-normal text-3xl text-heading leading-tight [overflow-wrap:anywhere] sm:px-6">
          {title}
        </DialogTitle>
        <div className="flex flex-col gap-5 overflow-y-auto border-y px-4 py-4 sm:px-6">
          {children}
        </div>
        <DialogFooter className="flex-row flex-wrap items-center justify-end px-4 py-3 sm:px-6">
          {actions}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** What changes in each slot, and what the Agents involved are left without. */
export function SwapRows({
  agent,
  slots,
  kept,
  empty,
  finished = false,
}: Pick<BuildEquipPlan, 'agent' | 'kept' | 'empty'> & {
  slots: SwapRowProps[]
  finished?: boolean
}) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const filled = kept.filter((slot) => !empty[agent]?.includes(slot))
  return (
    <>
      {Object.entries(empty).map(([agent, slots]) => (
        <p key={agent}>
          {t(finished ? 'swapsLeftEmpty' : 'equipLeavesEmpty', {
            count: slots.length,
            agent: t(`charNames_gen:${agent}`),
            slots: slotNames(t, slots),
          })}
        </p>
      ))}
      <ul className="flex flex-col gap-5">
        {slots.map((slot) => (
          <SwapRow key={slot.incoming.id} {...slot} />
        ))}
      </ul>
      {!!filled.length && (
        <p>
          {t('equipKeptSlots', {
            slots: slotNames(t, filled),
          })}
        </p>
      )}
    </>
  )
}

type SwapRowProps = BuildEquipPlan['slots'][number] &
  Partial<Pick<SwapProgress, 'planned' | 'state'>>

function SwapRow({
  incoming,
  displaced,
  planned = incoming,
  state = 'left',
}: SwapRowProps) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const { location } = incoming
  const agent = location && t(`charNames_gen:${location}`)
  const place = () => {
    if (state === 'gone') return t('swapGone')
    if (!agent) return t('equipInInventory')
    const moved = state === 'left' && location !== planned.location
    return t(moved ? 'swapMoved' : 'equipWornBy', { agent })
  }
  return (
    <li>
      <div className="mb-1 flex items-center justify-between gap-2">
        <h3 className="font-semibold">
          {'slotKey' in incoming
            ? t('equipSlot', { slot: incoming.slotKey })
            : t('equipEngineSlot')}
        </h3>
        {state === 'done' && (
          <p className="flex items-center gap-1.5">
            <CheckIcon className="size-5 text-positive" />
            {t('swapDone')}
          </p>
        )}
        {state === 'gone' && (
          <TriangleAlertIcon className="size-5 text-destructive" />
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Piece item={incoming} planned={planned} place={place()} />
        {displaced ? (
          <Piece
            item={displaced}
            replaced
            place={agent ? t('equipGoesTo', { agent }) : t('equipToInventory')}
          />
        ) : (
          state === 'left' && (
            <p className="text-muted-foreground">{t('equipFillsEmpty')}</p>
          )
        )}
      </div>
    </li>
  )
}

/** Says if a piece no longer has the level or stats that the list first showed. */
function changeNote(
  t: TFunction<'page_optimize'>,
  item: Equipment,
  planned: Equipment
) {
  if (item.level !== planned.level)
    return t('swapLevelled', { level: planned.level })
  // The rest, such as its lock, doesn't show in the list.
  const stats = (piece: Equipment) =>
    'slotKey' in piece
      ? JSON.stringify(piece.substats)
      : `${piece.phase}:${piece.modification}`
  return stats(item) !== stats(planned) && t('swapChanged')
}

/** The card has the set and phase only as pictures, so they are also in words. */
function Piece({
  item,
  planned = item,
  place,
  replaced = false,
}: {
  item: Equipment
  planned?: Equipment
  place: string
  replaced?: boolean
}) {
  const { t } = useTranslation([
    'page_optimize',
    'discNames_gen',
    'wengineNames_gen',
  ])
  const name =
    'slotKey' in item
      ? t('equipDisc', {
          name: t(`discNames_gen:${item.setKey}`),
          level: item.level,
        })
      : t('equipEngine', {
          name: t(`wengineNames_gen:${item.key}`),
          level: item.level,
          phase: item.phase,
        })
  const changed = changeNote(t, item, planned)
  return (
    <div className="flex min-w-0 flex-col justify-between gap-1.5 [overflow-wrap:anywhere]">
      <div>
        <p className={cn(!replaced && 'font-semibold')}>
          {replaced ? t('equipReplaces', { name }) : name}
        </p>
        <p className="text-muted-foreground">{place}</p>
        {changed && <p className="text-muted-foreground">{changed}</p>}
      </div>
      {'slotKey' in item ? (
        <CompactDiscCard disc={item} slotKey={item.slotKey} />
      ) : (
        <CompactWengineCard wengine={item} />
      )}
    </div>
  )
}
