import { useBoolState } from '@zenless-companion/common/react-util'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Trans, useTranslation } from 'react-i18next'
import { GearDialog } from '../../Components/GearDialog'
import card from './card-sc.png'
import full from './full-sc.png'

export function ScanInfoModal() {
  const { t } = useTranslation('disc', { keyPrefix: 'editor.scanInfo' })
  const [show, onOpen, onClose] = useBoolState()
  return (
    <>
      <Button
        variant="link"
        onClick={onOpen}
        className="px-0 pointer-coarse:h-11"
      >
        {t('title')}
      </Button>
      {show && (
        <GearDialog
          title={t('title')}
          onClose={onClose}
          className="sm:max-w-2xl"
        >
          <div className="flex flex-col items-start gap-4">
            <p className="font-medium text-heading">{t('language')}</p>
            <p>
              <Trans t={t} i18nKey="full" />
            </p>
            <img
              loading="lazy"
              decoding="async"
              src={full}
              alt={t('fullAlt')}
              className="aspect-[1924/1081] w-full max-w-xl rounded-md"
            />
            <p>
              <Trans t={t} i18nKey="crop" />
            </p>
            <img
              loading="lazy"
              decoding="async"
              src={card}
              alt={t('cropAlt')}
              className="aspect-[481/863] h-96 rounded-md"
            />
          </div>
        </GearDialog>
      )}
    </>
  )
}
