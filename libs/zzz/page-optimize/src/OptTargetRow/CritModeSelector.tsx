import { critModeKeys } from '@zenless-companion/zzz/db'
import {
  useDatabaseContext,
  useTargetSetting,
} from '@zenless-companion/zzz/db-ui'
import { useSetupOwner } from '@zenless-companion/zzz/formula-ui'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { useTranslation } from 'react-i18next'
import { ChoiceMenu } from '../ChoiceMenu'
import { hitModeId } from '../optimizeSections'

export function CritModeSelector() {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const key = useSetupOwner()!
  const critMode = useTargetSetting(key, 'critMode')
  return (
    <ChoiceMenu
      id={hitModeId}
      title={t('hitMode', { mode: t(`hitModes.${critMode}`) })}
      value={critMode}
      choices={critModeKeys
        .filter(
          (k) =>
            k !== 'doubleCrit' || getCharacterMeta(key).specialty === 'armorer'
        )
        .map((k) => ({ value: k, label: t(`hitModes.${k}`) }))}
      onChange={(critMode) =>
        database.teams.setTargetSettings(key, { critMode })
      }
    />
  )
}
