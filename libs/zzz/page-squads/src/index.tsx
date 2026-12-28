import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { PageHeading } from '@zenless-companion/zzz/kit/page'
import { useTranslation } from 'react-i18next'
import page_squads from '../../localization/assets/locales/en/page_squads.json'

registerEnglish({ page_squads })

export default function PageSquads() {
  const { t } = useTranslation('page_squads')
  return <PageHeading>{t('title')}</PageHeading>
}
