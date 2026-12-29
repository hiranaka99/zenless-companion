import { registerEnglish } from '@zenless-companion/zzz/i18n'
import '@zenless-companion/zzz/i18n/inventory'
import { useDataManagerSize } from '@zenless-companion/common/database-ui'
import type { ICachedNamedSquad } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { PageHeading } from '@zenless-companion/zzz/kit/page'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@zenless-companion/zzz/kit/tabs'
import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import bangbooNames_gen from '../../dm-localization/assets/locales/en/bangbooNames_gen.json'
import page_squads from '../../localization/assets/locales/en/page_squads.json'
import { SquadEditor } from './LazySquadEditor'
import { MySquads } from './MySquads'

registerEnglish({ page_squads, bangbooNames_gen })

const Endgame = lazy(() =>
  import('./Endgame.js').then(({ Endgame }) => ({ default: Endgame }))
)

const views = ['squads', 'endgame'] as const

export default function PageSquads() {
  const { t } = useTranslation('page_squads')
  const { namedSquads } = useDatabaseContext().database
  const count = useDataManagerSize(namedSquads)
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'endgame' ? 'endgame' : 'squads'
  const [editing, setEditing] = useState<ICachedNamedSquad | 'new'>()
  return (
    <Tabs
      value={view}
      onValueChange={(view) =>
        setParams(view === 'endgame' ? { view } : {}, { replace: true })
      }
      className="gap-0"
    >
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4 border-b pb-4">
        <PageHeading>{t('title')}</PageHeading>
        <TabsList
          variant="line"
          aria-label={t('views.label')}
          className="group-data-[orientation=horizontal]/tabs:h-11 md:group-data-[orientation=horizontal]/tabs:h-9"
        >
          {views.map((view) => (
            <TabsTrigger
              key={view}
              value={view}
              className="px-3 text-[.9375rem]"
            >
              {t(`views.${view}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        {view === 'squads' && !!count && (
          <Button
            className="ml-auto h-11 md:h-9"
            onClick={() => setEditing('new')}
          >
            {t('new')}
          </Button>
        )}
      </div>
      <TabsContent value="squads">
        <MySquads onNew={() => setEditing('new')} onEdit={setEditing} />
      </TabsContent>
      <TabsContent value="endgame">
        <Suspense fallback={<Skeleton className="mt-8 h-48 w-full" />}>
          <Endgame />
        </Suspense>
      </TabsContent>
      {editing && (
        <SquadEditor
          squad={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(undefined)}
        />
      )}
    </Tabs>
  )
}
