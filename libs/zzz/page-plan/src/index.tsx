import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { PageHeading } from '@zenless-companion/zzz/kit/page'
import { useTranslation } from 'react-i18next'
import page_plan from '../../localization/assets/locales/en/page_plan.json'

registerEnglish({ page_plan })

export default function PagePlan() {
  const { t } = useTranslation('page_plan')
  return <PageHeading>{t('title')}</PageHeading>
}
