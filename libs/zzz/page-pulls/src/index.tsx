import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { PageHeading } from '@zenless-companion/zzz/kit/page'
import { useTranslation } from 'react-i18next'
import page_pulls from '../../localization/assets/locales/en/page_pulls.json'

registerEnglish({ page_pulls })

export default function PagePulls() {
  const { t } = useTranslation('page_pulls')
  return <PageHeading>{t('title')}</PageHeading>
}
