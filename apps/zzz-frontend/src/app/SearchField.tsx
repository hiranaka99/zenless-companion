import { SearchIcon } from 'lucide-react'
import { type ComponentType, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

const load = () => import('./SearchDialog.js')
const prefetch = () => void load().catch(() => {})

const overlays =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"][data-state="open"]'

function isShortcut(event: KeyboardEvent) {
  if (event.defaultPrevented || event.altKey) return false
  if (document.querySelector(overlays)) return false
  if (event.ctrlKey || event.metaKey) return event.key.toLowerCase() === 'k'
  const typing =
    event.target instanceof Element &&
    event.target.closest('input, textarea, select, [contenteditable]')
  return event.key === '/' && !typing
}

/** Finds Agents, sets, W-Engines and pages. The names load when it opens. */
export function SearchField() {
  const { t } = useTranslation('ui')
  const [open, setOpen] = useState(false)
  const [Dialog, setDialog] = useState<ComponentType<{ onClose: () => void }>>()
  useEffect(() => {
    if (!open || Dialog) return
    let closed = false
    load()
      .then(({ SearchDialog }) => {
        if (!closed) setDialog(() => SearchDialog)
      })
      .catch((error) => {
        console.error(error)
        if (closed) return
        setOpen(false)
        alert(t('find.failed'))
      })
    return () => {
      closed = true
    }
  }, [open, Dialog, t])
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!isShortcut(event)) return
      event.preventDefault()
      setOpen(true)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <>
      <button
        type="button"
        aria-label={t('find.label')}
        aria-haspopup="dialog"
        aria-keyshortcuts="/ Control+K"
        onClick={() => setOpen(true)}
        onPointerEnter={prefetch}
        onFocus={prefetch}
        className="flex size-11 items-center justify-center gap-2 rounded-sm text-[0.9375rem] transition-colors hover:bg-accent lg:size-9 min-[90rem]:w-68 min-[90rem]:justify-start min-[90rem]:border min-[90rem]:border-input min-[90rem]:px-3 min-[90rem]:text-muted-foreground min-[90rem]:hover:bg-card"
      >
        <SearchIcon
          className="size-5 shrink-0 min-[90rem]:size-4"
          aria-hidden
        />
        <span className="hidden min-[90rem]:inline">{t('find.label')}</span>
      </button>
      {open && Dialog && <Dialog onClose={() => setOpen(false)} />}
    </>
  )
}
