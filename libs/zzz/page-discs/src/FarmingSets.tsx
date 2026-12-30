import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import type { DiscSetKey } from '@zenless-companion/zzz/consts'
import { useTranslation } from 'react-i18next'

export function FarmingSets({ sets }: { sets: DiscSetKey[] }) {
  const { t } = useTranslation('discNames_gen')
  return (
    <ul className="flex flex-col gap-x-5 gap-y-1 sm:flex-row sm:flex-wrap">
      {sets.map((key) => (
        <li key={key} className="flex items-center gap-2 wrap-anywhere">
          <img src={discDefIcon(key)} alt="" className="size-8 shrink-0" />
          {t(key)}
        </li>
      ))}
    </ul>
  )
}
