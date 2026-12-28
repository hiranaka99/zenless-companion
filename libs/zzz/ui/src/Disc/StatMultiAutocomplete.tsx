import { iconInlineProps } from '@zenless-companion/common/svgicons'
import { GeneralAutocompleteMulti } from '@zenless-companion/common/ui'
import { getUnitStr } from '@zenless-companion/common/util'
import type {
  DiscMainStatKey,
  DiscSubStatKey,
} from '@zenless-companion/zzz/consts'
import { StatIcon } from '@zenless-companion/zzz/svgicons/stat'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

type DiscStatKey = DiscMainStatKey | DiscSubStatKey

function toImg(key: DiscStatKey) {
  return <StatIcon statKey={key} iconProps={iconInlineProps} />
}

export function StatMultiAutocomplete<K extends DiscStatKey>({
  allKeys,
  ...props
}: {
  allKeys: readonly K[]
  label: string
  valueKeys: K[]
  onChange: (keys: K[]) => void
  totals: Record<K, string>
  fullWidth?: boolean
}) {
  const { t } = useTranslation('statKey_gen')
  const options = useMemo(() => {
    const label = (key: DiscStatKey) => `${t(key)}${getUnitStr(key)}`
    return allKeys.map((key) => ({ key, label: label(key) }))
  }, [allKeys, t])
  return (
    <GeneralAutocompleteMulti<K> options={options} toImg={toImg} {...props} />
  )
}
