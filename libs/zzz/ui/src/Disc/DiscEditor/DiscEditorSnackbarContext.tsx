import { Button } from '@zenless-companion/zzz/kit/button'
import { XIcon } from 'lucide-react'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { GearAlert } from '../../Components/GearAlert'
import { GearMoveContext, GearMoveProvider } from '../../GearMove'
import { DISC_MOVE_DURATION_MS } from '../useDiscMove'

const messageKeys = {
  added: 'editor.discAdded',
  updated: 'editor.discUpdated',
  duplicate: 'editor.dupeDisc',
  removed: 'editor.discRemoved',
} as const

export type DiscEditorSnackbarKind = keyof typeof messageKeys
type SnackbarItem = { id: number; kind: DiscEditorSnackbarKind }

const DiscEditorSnackbarContext = createContext<
  ((kind: DiscEditorSnackbarKind) => void) | null
>(null)

export function DiscEditorSnackbarProvider({
  children,
}: {
  children: ReactNode
}) {
  const snackbarIdRef = useRef(0)
  const [snackbars, setSnackbars] = useState<SnackbarItem[]>([])

  const pushSnackbar = useCallback((kind: DiscEditorSnackbarKind) => {
    const item = { id: ++snackbarIdRef.current, kind }
    setSnackbars((prev) => [...prev, item])
  }, [])

  function dismiss(id: number) {
    setSnackbars((prev) => prev.filter((item) => item.id !== id))
  }

  const editor = (
    <DiscEditorSnackbarContext.Provider value={pushSnackbar}>
      {children}
      {!!snackbars.length &&
        // The page behind an open editor is hidden from screen readers.
        createPortal(
          <div
            data-gear-toast
            className="pointer-events-auto fixed bottom-4 left-4 z-60 flex w-80 max-w-[calc(100vw-2rem)] flex-col-reverse gap-2"
          >
            {snackbars.map(({ id, kind }) => (
              <Toast key={id} kind={kind} onClose={() => dismiss(id)} />
            ))}
          </div>,
          document.body
        )}
    </DiscEditorSnackbarContext.Provider>
  )
  // The Agent editor already shows a message for all of its gear.
  return useContext(GearMoveContext) ? (
    editor
  ) : (
    <GearMoveProvider moveDuration={DISC_MOVE_DURATION_MS}>
      {editor}
    </GearMoveProvider>
  )
}

function Toast({
  kind,
  onClose,
}: {
  kind: DiscEditorSnackbarKind
  onClose: () => void
}) {
  const { t } = useTranslation(['disc', 'ui'])
  const [held, setHeld] = useState(false)
  const close = useEffectEvent(onClose)
  useEffect(() => {
    if (held) return
    const timeout = window.setTimeout(close, 4000)
    return () => window.clearTimeout(timeout)
  }, [held])
  return (
    <GearAlert
      tone={kind === 'duplicate' ? 'warning' : 'success'}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="flex-nowrap bg-popover shadow-lg"
      action={
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('ui:close')}
          onClick={onClose}
          className="pointer-coarse:size-11"
        >
          <XIcon />
        </Button>
      }
    >
      {t(messageKeys[kind])}
    </GearAlert>
  )
}

export function useDiscEditorSnackbar() {
  const pushSnackbar = useContext(DiscEditorSnackbarContext)
  if (!pushSnackbar) {
    throw new Error(
      'useDiscEditorSnackbar must be used within DiscEditorSnackbarProvider'
    )
  }
  return pushSnackbar
}
