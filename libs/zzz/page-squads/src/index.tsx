import './translations'
import { useDataManagerSize } from '@zenless-companion/common/database-ui'
import type { ICachedNamedSquad } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { PageHeading } from '@zenless-companion/zzz/kit/page'
import { Toggle } from '@zenless-companion/zzz/kit/toggle'
import { Rows3Icon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useSearchParams } from 'react-router-dom'
import { SquadEditor } from './LazySquadEditor'
import { MySquads } from './MySquads'
import { OptimizeDialog } from './OptimizeDialog'
import { readRecovery } from './recovery'
import { useNames } from './useNames'

export default function PageSquads() {
  const { t } = useTranslation('page_squads')
  const { database } = useDatabaseContext()
  const { namedSquads } = database
  const names = useNames()
  const [compact, setCompact] = useState(false)
  const [saved, setSaved] = useState('')
  const [recovery, setRecovery] = useState(() => readRecovery(database))
  const retry =
    recovery && 'optimize' in recovery
      ? namedSquads.get(recovery.optimize)
      : undefined
  const count = useDataManagerSize(namedSquads)
  const [params] = useSearchParams()
  const [editing, setEditing] = useState<ICachedNamedSquad | 'new' | undefined>(
    () =>
      recovery && 'draft' in recovery ? (recovery.original ?? 'new') : undefined
  )
  function close() {
    setEditing(undefined)
    setRecovery(undefined)
  }
  if (params.get('view') === 'endgame')
    return <Navigate to="/endgame" replace />
  return (
    <>
      <div className="flex flex-wrap items-end gap-4 border-b pb-4">
        <PageHeading>{t('title')}</PageHeading>
        {!!count && (
          <div className="ml-auto flex items-center gap-2">
            <Toggle
              pressed={compact}
              onPressedChange={setCompact}
              className="h-11 min-w-11 md:h-9"
              aria-label={t('compact')}
            >
              <Rows3Icon />
              <span className="hidden sm:inline">{t('compact')}</span>
            </Toggle>
            <Button className="h-11 md:h-9" onClick={() => setEditing('new')}>
              {t('new')}
            </Button>
          </div>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {saved}
      </p>
      <MySquads
        compact={compact}
        onNew={() => setEditing('new')}
        onEdit={setEditing}
      />
      {retry && recovery && 'optimize' in recovery && (
        <OptimizeDialog
          squad={retry}
          initialAgent={recovery.agent}
          onClose={close}
        />
      )}
      {editing && (
        <SquadEditor
          squad={editing === 'new' ? undefined : editing}
          draft={recovery && 'draft' in recovery ? recovery.draft : undefined}
          onSaved={(id) => {
            const squad = namedSquads.get(id)
            if (squad) setSaved(t('saved', { name: names.squad(squad) }))
          }}
          onClose={close}
        />
      )}
    </>
  )
}
