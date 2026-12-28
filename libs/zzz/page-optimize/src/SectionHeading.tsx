import { SectionHeading as KitHeading } from '@zenless-companion/zzz/kit/page'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

export function SectionHeading({
  title,
  adornment,
}: {
  title: string
  adornment?: ReactNode
}) {
  const { t } = useTranslation('page_optimize')
  return (
    <KitHeading className="mb-2 flex items-center gap-2">
      {t(title)}
      {adornment}
    </KitHeading>
  )
}
