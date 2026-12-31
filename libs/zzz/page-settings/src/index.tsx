import { registerEnglish } from '@zenless-companion/zzz/i18n'
import '@zenless-companion/zzz/i18n/inventory'
import { PageHeading } from '@zenless-companion/zzz/kit/page'
import { DatabaseSettings } from '@zenless-companion/zzz/ui/settings'
import type { PropsWithChildren } from 'react'
import { useTranslation } from 'react-i18next'
import page_settings from '../../localization/assets/locales/en/page_settings.json'
import { LiveImportSection } from './LiveImportSection'
import { StorageUsage } from './StorageUsage'

export { LiveImportContent, LiveImportSection } from './LiveImportSection'
export { StorageUsage }

registerEnglish({ page_settings })

export default function PageSettings({ children }: PropsWithChildren) {
  const { t } = useTranslation(['page_settings', 'common'])
  return (
    <div className="flex max-w-3xl flex-col text-[0.9375rem]">
      <PageHeading className="pb-6">{t('title')}</PageHeading>
      {children ?? <LiveImportSection />}
      <DatabaseSettings />
      <StorageUsage />
    </div>
  )
}
