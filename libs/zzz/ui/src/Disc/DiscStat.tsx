import type {
  DiscMainStatKey,
  DiscSubStatKey,
} from '@zenless-companion/zzz/consts'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import { useTranslation } from 'react-i18next'
import { formatLabels } from '../Components/labelList'
import { discStatName } from './discStats'

type DiscStatKey = DiscMainStatKey | DiscSubStatKey

/** Only distinguish percentage stats when the flat version also exists. */
export function DiscStat({ statKey }: { statKey: DiscStatKey }) {
  return <StatLabel statKey={statKey}>{discStatName(statKey)}</StatLabel>
}

export function DiscStatList({ stats }: { stats: readonly DiscStatKey[] }) {
  const { i18n } = useTranslation('disc')
  const list = getListFormat(i18n.resolvedLanguage, { type: 'unit' })
  return formatLabels(
    list,
    stats.map((key) => (
      <span className="inline-block max-w-full" key={key}>
        <DiscStat statKey={key} />
      </span>
    ))
  )
}
