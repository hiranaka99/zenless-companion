import { Button } from '@zenless-companion/zzz/kit/button'
import { optimizeAddress } from '@zenless-companion/zzz/util'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { EmptyState } from './EmptyState'

/** For an address that names nothing in the app, or an Agent it doesn't know. */
export function NotFound({ agent = false }: { agent?: boolean }) {
  const { t } = useTranslation('ui')
  return (
    <EmptyState title={t('notFound.title')}>
      <p>{t(agent ? 'notFound.agent' : 'notFound.address')}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild className="max-md:min-h-11">
          <Link to="/characters">{t('notFound.characters')}</Link>
        </Button>
        <Button asChild variant="outline" className="max-md:min-h-11">
          <Link to={optimizeAddress()}>{t('notFound.optimize')}</Link>
        </Button>
      </div>
    </EmptyState>
  )
}
