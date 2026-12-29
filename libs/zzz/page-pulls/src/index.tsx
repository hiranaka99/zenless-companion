import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import '@zenless-companion/zzz/i18n/inventory'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { Button } from '@zenless-companion/zzz/kit/button'
import { PageHeading, SectionHeading } from '@zenless-companion/zzz/kit/page'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@zenless-companion/zzz/kit/tabs'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import page_pulls from '../../localization/assets/locales/en/page_pulls.json'
import { AllPulls, noFilters } from './AllPulls'
import { OpenChannels } from './OpenChannels'
import { initialPlan, PullOdds } from './PullOdds'
import { channelHistories } from './pulls'
import { SRankHistory } from './SRankHistory'
import { useFormat } from './useFormat'

registerEnglish({ page_pulls })

const views = ['channels', 'odds', 'history', 'all'] as const

export default function PagePulls() {
  const { t } = useTranslation('page_pulls')
  const { database } = useDatabaseContext()
  const { channels, items, updatedAt } = useDataEntryBase(database.accountData)
  const history = useDataEntryBase(database.pullHistory)
  const summary = useMemo(
    () => channelHistories(history.pulls),
    [history.pulls]
  )
  const { histories } = summary
  const { dateTime } = useFormat()
  const [params, setParams] = useSearchParams()
  const view = views.find((view) => view === params.get('view')) ?? views[0]
  // Kept here, because a tab forgets its state when another one opens.
  const [filters, setFilters] = useState(noFilters)
  const [plan, setPlan] = useState(initialPlan)
  const odds = (
    <PullOdds
      channels={channels}
      items={items}
      histories={histories}
      plan={plan}
      onChange={setPlan}
    />
  )
  const wasRead = !!history.channels.length
  const hasData = channels?.length || histories.length || wasRead || items
  if (!hasData)
    return (
      <div className="grid gap-12">
        <PageHeading>{t('title')}</PageHeading>
        <NoData />
        <section>
          <SectionHeading className="mb-5">{t('views.odds')}</SectionHeading>
          {odds}
        </section>
      </div>
    )
  const noPulls = !histories.length && (
    <p className="max-w-prose text-muted-foreground">
      {t(wasRead ? 'history.empty' : 'history.setting')}
    </p>
  )
  return (
    <Tabs
      value={view}
      onValueChange={(view) =>
        setParams(view === views[0] ? {} : { view }, { replace: true })
      }
      className="gap-6"
    >
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4 border-b pb-4">
        <PageHeading>{t('title')}</PageHeading>
        <TabsList
          variant="line"
          aria-label={t('views.label')}
          className="max-sm:w-full max-sm:gap-0 max-sm:px-0 group-data-[orientation=horizontal]/tabs:h-11 md:group-data-[orientation=horizontal]/tabs:h-9"
        >
          {views.map((view) => (
            <TabsTrigger
              key={view}
              value={view}
              className="px-1 max-sm:whitespace-normal max-sm:leading-tight sm:px-3 sm:text-[.9375rem]"
            >
              {t(`views.${view}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        {updatedAt !== undefined && (
          <p className="text-muted-foreground lg:ml-auto">
            {t('updated', { date: dateTime(updatedAt) })}
          </p>
        )}
      </div>
      <TabsContent value="channels">
        <OpenChannels channels={channels} items={items} histories={histories} />
      </TabsContent>
      <TabsContent value="odds">{odds}</TabsContent>
      <TabsContent value="history">
        {noPulls || (
          <SRankHistory histories={histories} highest={summary.highest} />
        )}
      </TabsContent>
      <TabsContent value="all">
        {noPulls || (
          <AllPulls summary={summary} filters={filters} onFilter={setFilters} />
        )}
      </TabsContent>
    </Tabs>
  )
}

function NoData() {
  const { t } = useTranslation('page_pulls')
  return (
    <section>
      <SectionHeading>{t('noData.title')}</SectionHeading>
      <p className="mt-2 max-w-prose">{t('noData.text')}</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button asChild className="max-md:h-11">
          <Link to="/settings">{t('noData.settings')}</Link>
        </Button>
        <Button asChild variant="outline" className="max-md:h-11">
          <a
            href="https://github.com/hiranaka99/ZZZ-Fetcher"
            target="_blank"
            rel="noreferrer"
          >
            {t('noData.fetcher')}
          </a>
        </Button>
      </div>
    </section>
  )
}
