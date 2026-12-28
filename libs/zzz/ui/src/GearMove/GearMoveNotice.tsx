import { Button } from '@zenless-companion/zzz/kit/button'
import { XIcon } from 'lucide-react'
import { type ComponentProps, type Ref, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { NoticeSnackbar } from '../Components/NoticeSnackbar'
import type { GearNotice } from './useGearMove'
import { noticeSeverity, useGearMoveText } from './useGearMoveText'

type GearMoveNoticeProps = {
  notice: GearNotice
  onUndo: () => void
  /** The reason is missing if the player used the close button. */
  onClose: ComponentProps<typeof NoticeSnackbar>['onClose']
  /** How long a move stays. By default until the player closes it. */
  moveDuration?: number
  ref?: Ref<HTMLDivElement>
}

/** What the player can do about a message, such as Undo. */
export function NoticeButton(props: ComponentProps<typeof Button>) {
  return (
    <Button
      variant="link"
      {...props}
      className="h-11 px-3 font-semibold underline"
    />
  )
}

export function GearMoveNotice(props: GearMoveNoticeProps) {
  return (
    // The names of the other kind of gear may still have to load.
    <Suspense fallback={null}>
      <Notice {...props} />
    </Suspense>
  )
}

function Notice({
  notice,
  onUndo,
  onClose,
  moveDuration,
  ref,
}: GearMoveNoticeProps) {
  const { t } = useTranslation('ui')
  const { lines } = useGearMoveText(notice.kind)
  const { move, result } = notice
  return (
    <NoticeSnackbar
      ref={ref}
      key={result ?? notice.kind + move.moved.id + move.moved.location}
      autoHideDuration={move ? (moveDuration ?? null) : 4000}
      severity={noticeSeverity(notice)}
      onClose={onClose}
      action={
        move && (
          <>
            <NoticeButton onClick={onUndo}>{t('gearMove.undo')}</NoticeButton>
            {!moveDuration && (
              <Button
                variant="ghost"
                aria-label={t('close')}
                className="size-11"
                onClick={() => onClose()}
              >
                <XIcon />
              </Button>
            )}
          </>
        )
      }
    >
      {lines(notice).map((line) => (
        <div key={line}>{line}</div>
      ))}
    </NoticeSnackbar>
  )
}
