import { registerEnglish } from '@zenless-companion/zzz/i18n'
import '@zenless-companion/zzz/i18n/inventory'
import { useDataManagerSize } from '@zenless-companion/common/database-ui'
import type { ICachedNamedSquad } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { PageHeading } from '@zenless-companion/zzz/kit/page'
import { lazy, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useSearchParams } from 'react-router-dom'
import bangbooNames_gen from '../../dm-localization/assets/locales/en/bangbooNames_gen.json'
import page_squads from '../../localization/assets/locales/en/page_squads.json'
import { SquadEditor } from './LazySquadEditor'
import { MySquads } from './MySquads'

registerEnglish({ page_squads, bangbooNames_gen })

export const Endgame = lazy(() =>
  import('./Endgame.js').then(({ Endgame }) => ({ default: Endgame }))
)

export default function PageSquads() {
  const { t } = useTranslation('page_squads')
  const { namedSquads } = useDatabaseContext().database
  const count = useDataManagerSize(namedSquads)
  const [params] = useSearchParams()
  const [editing, setEditing] = useState<ICachedNamedSquad | 'new'>()
  if (params.get('view') === 'endgame')
    return <Navigate to="/endgame" replace />
  return (
    <>
      <div className="flex flex-wrap items-end gap-4 border-b pb-4">
        <PageHeading>{t('title')}</PageHeading>
        {!!count && (
          <Button
            className="ml-auto h-11 md:h-9"
            onClick={() => setEditing('new')}
          >
            {t('new')}
          </Button>
        )}
      </div>
      <MySquads onNew={() => setEditing('new')} onEdit={setEditing} />
      {editing && (
        <SquadEditor
          squad={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(undefined)}
        />
      )}
    </>
  )
}
