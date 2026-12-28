import { Button } from '@zenless-companion/zzz/kit/button'
import { RefreshCwIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function ReloadButton() {
  const { t } = useTranslation('ui')
  return (
    <Button className="max-md:min-h-11" onClick={() => location.reload()}>
      <RefreshCwIcon aria-hidden />
      {t('error.reload')}
    </Button>
  )
}
