import { useOutdated } from '@zenless-companion/zzz/db-ui'
import { Notice } from '@zenless-companion/zzz/kit/notice'
import { useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { ReloadButton } from './ReloadButton'

/**
 * Tells the player why this tab stopped saving, until they reload it. Sticks to
 * the bottom of the window, since the header and command bar stick to the top.
 */
export function OutdatedMessage() {
  return useOutdated() ? <Message /> : null
}

function Message() {
  const { t } = useTranslation('ui')
  const [layer] = useState(() => document.createElement('div'))
  useLayoutEffect(() => {
    Object.assign(layer.style, {
      position: 'sticky',
      bottom: '0',
      // Above dialogs, menus and tooltips.
      zIndex: '100',
      // An open dialog turns off the pointer for the rest of the body.
      pointerEvents: 'auto',
    })
    document.body.append(layer)
    // An open dialog hides everything else in the body from screen readers.
    const observer = new MutationObserver(() => {
      if (layer.ariaHidden) layer.removeAttribute('aria-hidden')
    })
    observer.observe(layer, { attributeFilter: ['aria-hidden'] })
    return () => {
      observer.disconnect()
      layer.remove()
    }
  }, [layer])
  return createPortal(
    <Notice
      tone="warning"
      className="rounded-none border-x-0 border-b-0 bg-popover md:px-8"
      action={<ReloadButton />}
    >
      {t('error.outdatedTab')}
    </Notice>,
    layer
  )
}
