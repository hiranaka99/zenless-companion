import { maxBuildsToShowList, type OptConfig } from '@zenless-companion/zzz/db'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@zenless-companion/zzz/kit/select'
import { useTranslation } from 'react-i18next'

export function BuildsSelector({
  maxBuildsToShow,
  optConfigId,
}: {
  maxBuildsToShow: OptConfig['maxBuildsToShow']
  optConfigId: string
}) {
  const { database } = useDatabaseContext()
  const { t } = useTranslation('page_optimize')
  function change(value: string) {
    const count = maxBuildsToShowList.find((n) => String(n) === value)
    if (count) database.optConfigs.set(optConfigId, { maxBuildsToShow: count })
  }
  return (
    <Select value={String(maxBuildsToShow)} onValueChange={change}>
      <SelectTrigger
        aria-label={t('buildLimit')}
        title={t('buildDropdownDesc')}
        className="max-md:min-h-11"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" aria-label={t('buildLimit')}>
        {maxBuildsToShowList.map((n) => (
          <SelectItem key={n} value={String(n)}>
            {t('build', { count: n })}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
