import { useBoolState } from '@zenless-companion/common/react-util'
import { Button } from '@zenless-companion/zzz/kit/button'
import { lazy, Suspense, useMemo } from 'react'
import { Trans, useTranslation } from 'react-i18next'

const UpgradesModal = lazy(() =>
  import('./UpgradesModal.js').then(({ UpgradesModal }) => ({
    default: UpgradesModal,
  }))
)

/** What the player can do with the discs that they selected. */
export function SelectionBar({
  hidden,
  showing,
  toggle,
  selected,
  onClear,
  onReview,
}: {
  hidden: number
  showing: boolean
  toggle: () => void
  selected: ReadonlySet<string>
  onClear: () => void
  onReview: () => void
}) {
  const { t } = useTranslation('disc')
  const [show, onShow, onHide] = useBoolState()
  const ids = useMemo(() => [...selected], [selected])
  return (
    <div className="flex flex-wrap items-center gap-2 border-t pt-2">
      <span role="status" className="text-sm tabular-nums">
        <Trans
          t={t}
          i18nKey={hidden ? 'selection.hidden' : 'selection.count'}
          values={{ hidden }}
          count={ids.length}
          components={{ strong: <strong /> }}
        />
      </span>
      {ids.length > 0 && (
        <Button
          variant="link"
          className="px-1 max-md:h-11 pointer-coarse:h-11"
          onClick={toggle}
        >
          {t(showing ? 'selection.back' : 'selection.show')}
        </Button>
      )}
      <Button
        variant="ghost"
        disabled={!ids.length}
        aria-label={t('selection.clearLabel')}
        onClick={onClear}
        className="max-md:h-11 max-md:px-2 pointer-coarse:h-11"
      >
        {t('selection.clear')}
      </Button>
      <Button
        disabled={!ids.length}
        variant="outline"
        onClick={onReview}
        className="max-md:h-11 pointer-coarse:h-11"
      >
        {t('review.send')}
      </Button>
      <Button
        variant="outline"
        disabled={!ids.length}
        onClick={onShow}
        className="max-md:h-11 pointer-coarse:h-11"
      >
        {t('selection.check')}
      </Button>
      {show && (
        <Suspense
          fallback={
            <div
              role="progressbar"
              aria-label={t('selection.loading')}
              className="h-1 basis-full animate-pulse rounded-full bg-primary motion-reduce:animate-none"
            />
          }
        >
          <UpgradesModal discIds={ids} onHide={onHide} />
        </Suspense>
      )}
    </div>
  )
}
