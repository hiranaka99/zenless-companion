import type { LocationKey } from '@zenless-companion/zzz/consts'
import type { ICachedWengine } from '@zenless-companion/zzz/db'
import { NoticeSnackbar } from '@zenless-companion/zzz/ui/components'
import {
  NoticeButton,
  noticeSeverity,
  useGearMove,
  useGearMoveText,
} from '@zenless-companion/zzz/ui/gear-move'
import { type RefObject, useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

export function useWengineMove(
  searchInput: RefObject<HTMLInputElement | null>
) {
  const { t } = useTranslation('page_wengine')
  const { lines, consequence, ownerText } = useGearMoveText('wengines')
  const { notice, saveWengine: save, undo: undoMove, dismiss } = useGearMove()
  // The row that the last move was made from.
  const source = useRef<Element | null>(null)
  const saveFromRow = useCallback(
    (...args: Parameters<typeof save>) => {
      const row = document.activeElement?.closest('[data-index]') ?? null
      const { status, id } = save(...args)
      if (status === 'moved') source.current = row
      return id
    },
    [save]
  )
  function saveWengine(draft: ICachedWengine) {
    return draft.id
      ? saveFromRow(draft.id, draft)
      : saveFromRow(undefined, draft)
  }
  const moveWengine = useCallback(
    (id: string, location: LocationKey) => {
      saveFromRow(id, { location })
    },
    [saveFromRow]
  )

  const result = notice?.result
  // A move result can also be displayed within a persistent addition notice.
  useEffect(() => {
    if (!result) return
    const timeout = window.setTimeout(dismiss, 4000)
    return () => window.clearTimeout(timeout)
  }, [result, dismiss])
  function restore() {
    undoMove()
    const picker =
      source.current?.isConnected &&
      source.current.querySelector<HTMLInputElement>('[role="combobox"]')
    if (picker) picker.focus()
    else searchInput.current?.focus({ preventScroll: true })
  }
  const move = notice?.move
  const undo = move && {
    id: move.moved.id,
    owner: ownerText(move.moved.location),
    /** What the move did to the gear of others, if anything. */
    consequence: consequence(move),
    dismiss,
    run: restore,
    button: (separate = false) => (
      <NoticeButton aria-keyshortcuts="Alt+U" onClick={restore}>
        {t(separate ? 'move.undoMove' : 'ui:gearMove.undo')}
        <kbd aria-hidden className="font-sans text-sm max-sm:hidden">
          Alt+U
        </kbd>
      </NoticeButton>
    ),
  }
  const summary =
    notice && lines(notice).map((line) => <div key={line}>{line}</div>)
  const severity = notice ? noticeSeverity(notice) : 'success'
  const moveNotice = summary && (
    <NoticeSnackbar severity={severity} onClose={dismiss}>
      {summary}
      {undo?.button()}
    </NoticeSnackbar>
  )
  return { moveWengine, saveWengine, moveNotice, undo, summary, severity }
}
