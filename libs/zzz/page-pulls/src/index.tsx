import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import '@zenless-companion/zzz/i18n/inventory'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { Button } from '@zenless-companion/zzz/kit/button'
import { PageHeading, SectionHeading } from '@zenless-companion/zzz/kit/page'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import page_pulls from '../../localization/assets/locales/en/page_pulls.json'
import { AllPulls } from './AllPulls'
import { OpenChannels } from './OpenChannels'
import { channelHistories } from './pulls'
import { SRankHistory } from './SRankHistory'
import { useFormat } from './useFormat'

registerEnglish({ page_pulls })

export default function PagePulls() {
  const { t } = useTranslation('page_pulls')
  const { database } = useDatabaseContext()
  const { channels, items, updatedAt } = useDataEntryBase(database.accountData)
  const history = useDataEntryBase(database.pullHistory)
  const histories = useMemo(
    () => channelHistories(history.pulls),
    [history.pulls]
  )
  const { dateTime } = useFormat()
  const wasRead = !!history.channels.length
  const hasData = channels?.length || histories.length || wasRead
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
      <div>
        <PageHeading>{t('title')}</PageHeading>
        {hasData && updatedAt !== undefined && (
          <p className="mt-2 text-muted-foreground">
            {t('updated', { date: dateTime(updatedAt) })}
          </p>
        )}
      </div>
      {hasData ? (
        <>
          <OpenChannels
            channels={channels}
            items={items}
            histories={histories}
          />
          <SRankHistory histories={histories} wasRead={wasRead} />
          {!!histories.length && <AllPulls histories={histories} />}
        </>
      ) : (
        <NoData />
      )}
    </div>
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
