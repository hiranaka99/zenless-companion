import type { DamageType } from '@zenless-companion/zzz/formula'
import { damageTypeKeysMap } from '@zenless-companion/zzz/formula-ui'
import { useTranslation } from 'react-i18next'
import { ChoiceMenu } from './ChoiceMenu'

export function DmgTypeDropdown<T extends DamageType>({
  dmgType,
  keys,
  setDmgType,
}: {
  dmgType?: T
  keys: readonly T[]
  setDmgType: (dmgType?: T) => void
}) {
  const { t } = useTranslation('page_optimize')
  const any = t('dmgType.any')
  return (
    <ChoiceMenu<T | 'any'>
      title={t('dmgType.title', {
        type: dmgType ? damageTypeKeysMap[dmgType] : any,
      })}
      value={dmgType ?? 'any'}
      choices={[
        { value: 'any', label: any },
        ...keys.map((value) => ({ value, label: damageTypeKeysMap[value] })),
      ]}
      onChange={(key) => setDmgType(key === 'any' ? undefined : key)}
    />
  )
}
