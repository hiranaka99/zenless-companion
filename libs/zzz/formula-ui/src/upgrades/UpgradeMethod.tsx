import { useId } from 'react'
import { useTranslation } from 'react-i18next'

/** What the numbers of upgrade candidates mean, and what they assume. */
export function UpgradeMethod() {
  const { t } = useTranslation('upgrades')
  const titleId = useId()
  return (
    // biome-ignore lint/a11y/useSemanticElements: not a group of fields
    <div role="group" aria-labelledby={titleId} className="text-sm">
      <p id={titleId} className="font-semibold text-heading">
        {t('method.title')}
      </p>
      <ul className="mt-1 max-w-[75ch] list-disc space-y-1 pl-5 text-muted-foreground">
        {(['oneDisc', 'maxLevel', 'chances', 'newSubstat'] as const).map(
          (key) => (
            <li key={key}>
              {t(`method.${key}`)}
              {key === 'chances' && ` ${t('method.assumeOdds')}`}
              {key === 'newSubstat' && ` ${t('method.assumeOrder')}`}
            </li>
          )
        )}
      </ul>
    </div>
  )
}
