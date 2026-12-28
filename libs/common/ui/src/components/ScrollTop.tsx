import { ArrowUpIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

export const scrollTopAnchorId = 'back-to-top-anchor'

export function ScrollTop() {
  const { t } = useTranslation('ui')
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 100)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  return (
    <button
      type="button"
      aria-label={t('scrollTop')}
      className={`fixed right-4 bottom-24 z-30 flex size-11 items-center justify-center rounded-full border bg-popover text-popover-foreground transition-opacity hover:bg-accent ${scrolled ? '' : 'invisible opacity-0'}`}
      onClick={() =>
        document
          .getElementById(scrollTopAnchorId)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    >
      <ArrowUpIcon className="size-5" aria-hidden />
    </button>
  )
}
