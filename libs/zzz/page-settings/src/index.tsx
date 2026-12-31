import { registerEnglish } from '@zenless-companion/zzz/i18n'
import '@zenless-companion/zzz/i18n/inventory'
import { PageHeading } from '@zenless-companion/zzz/kit/page'
import {
  DatabaseSettings,
  SettingsSection,
} from '@zenless-companion/zzz/ui/settings'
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
      {['localhost', '127.0.0.1'].includes(location.hostname) && (
        <SettingsSection title={t('mcp.title')} about={t('mcp.access')}>
          <a
            href="https://github.com/hiranaka99/zenless-companion-mcp"
            target="_blank"
            rel="noreferrer"
            className="text-primary underline underline-offset-4 hover:text-heading"
          >
            {t('mcp.repository')}
          </a>
          <ol className="list-decimal space-y-2 pl-5">
            <li>{t('mcp.setup')}</li>
            <li>{t('mcp.pair')}</li>
            <li>{t('mcp.verify')}</li>
          </ol>
          <p className="text-muted-foreground">{t('mcp.disconnect')}</p>
        </SettingsSection>
      )}
    </div>
  )
}
