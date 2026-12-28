import {
  Snackbar,
  type SnackbarCloseReason,
  type SnackbarProps,
} from '@mui/material'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Notice } from '@zenless-companion/zzz/kit/notice'
import { XIcon } from 'lucide-react'
import type { ComponentProps, ReactNode, Ref } from 'react'
import { useTranslation } from 'react-i18next'

export const undoButtonProps = {
  variant: 'text',
  color: 'inherit',
  sx: { minHeight: 44, fontWeight: 700 },
} as const

type Props = Pick<SnackbarProps, 'anchorOrigin' | 'autoHideDuration' | 'sx'> & {
  severity?: ComponentProps<typeof Notice>['tone']
  /** Replaces the close button. */
  action?: ReactNode
  role?: string
  closeText?: string
  children?: ReactNode
  ref?: Ref<HTMLDivElement>
  /** The close button has no Snackbar reason. */
  onClose: (reason?: SnackbarCloseReason) => void
}

/** Keep an undo action available when the player clicks elsewhere. */
export function NoticeSnackbar({
  ref,
  anchorOrigin = { vertical: 'bottom', horizontal: 'center' },
  autoHideDuration,
  sx,
  onClose,
  severity = 'success',
  action,
  closeText,
  ...notice
}: Props) {
  const { t } = useTranslation('ui')
  const close = closeText ?? t('close')
  return (
    <Snackbar
      ref={ref}
      open
      anchorOrigin={anchorOrigin}
      autoHideDuration={autoHideDuration}
      sx={sx}
      onClose={(_, reason) => {
        if (reason !== 'clickaway') onClose(reason)
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        // Snackbar ignores an Escape that a panel or tooltip has handled too.
        event.stopPropagation()
        onClose('escapeKeyDown')
      }}
    >
      <Notice
        {...notice}
        tone={severity}
        className="bg-popover py-2 shadow-lg"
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
    </Snackbar>
  )
}
