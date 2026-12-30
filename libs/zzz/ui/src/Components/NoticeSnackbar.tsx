import { Button } from '@zenless-companion/zzz/kit/button'
import { Notice } from '@zenless-companion/zzz/kit/notice'
import { cn } from 'cn'
import { XIcon } from 'lucide-react'
import {
  type ComponentProps,
  type ReactNode,
  type Ref,
  useEffect,
  useEffectEvent,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

type Props = {
  align?: 'right' | 'center'
  autoHideDuration?: number | null
  className?: string
  severity?: ComponentProps<typeof Notice>['tone']
  /** Replaces the close button. */
  action?: ReactNode
  role?: string
  closeText?: string
  children?: ReactNode
  ref?: Ref<HTMLDivElement>
  /** The close button has no reason. */
  onClose: (reason?: 'timeout' | 'escapeKeyDown') => void
}

/** Keep an undo action available when the player clicks elsewhere. */
export function NoticeSnackbar({
  ref,
  align = 'center',
  autoHideDuration,
  className,
  onClose,
  severity = 'success',
  action,
  closeText,
  ...notice
}: Props) {
  const { t } = useTranslation('ui')
  const close = closeText ?? t('close')
  const dismiss = useEffectEvent(onClose)
  const [timer, setTimer] = useState<'initial' | 'paused' | 'resumed'>(
    'initial'
  )

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented)
        dismiss('escapeKeyDown')
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [])

  useEffect(() => {
    if (autoHideDuration == null) return
    const pause = () => setTimer('paused')
    const resume = () => setTimer('resumed')
    window.addEventListener('blur', pause)
    window.addEventListener('focus', resume)
    return () => {
      window.removeEventListener('blur', pause)
      window.removeEventListener('focus', resume)
    }
  }, [autoHideDuration])

  useEffect(() => {
    if (autoHideDuration == null || timer === 'paused') return
    // After an interaction, give the player half the original time.
    const delay = timer === 'initial' ? autoHideDuration : autoHideDuration / 2
    const id = window.setTimeout(() => dismiss('timeout'), delay)
    return () => window.clearTimeout(id)
  }, [autoHideDuration, timer])

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: observes focus and Escape from the notice actions.
    <div
      ref={ref}
      data-slot="snackbar"
      role="presentation"
      className={cn(
        'fixed inset-x-2 bottom-[var(--notice-bottom,8px)] z-60 flex min-[600px]:bottom-[var(--notice-bottom,24px)]',
        align === 'center'
          ? 'justify-center min-[600px]:right-auto min-[600px]:left-1/2 min-[600px]:-translate-x-1/2'
          : 'justify-end min-[600px]:right-6 min-[600px]:left-auto',
        className
      )}
      onMouseEnter={() => setTimer('paused')}
      onMouseLeave={() => setTimer('resumed')}
      onFocus={() => setTimer('paused')}
      onBlur={() => setTimer('resumed')}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        // A panel or tooltip may already have handled Escape on capture.
        event.stopPropagation()
        onClose('escapeKeyDown')
      }}
    >
      <Notice
        {...notice}
        tone={severity}
        className={cn(
          'bg-popover py-2 shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95',
          // The close button alone always fits beside the text.
          !action && 'flex-nowrap'
        )}
        action={
          action || (
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label={close}
              title={close}
              onClick={() => onClose()}
            >
              <XIcon aria-hidden />
            </Button>
          )
        }
      />
    </div>
  )
}
