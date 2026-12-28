import { specialtyDefIcon } from '@zenless-companion/zzz/assets/common'
import {
  allSpecialtyKeys,
  type SpecialtyKey,
} from '@zenless-companion/zzz/consts'
import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { FilterToggles } from '../Components/FilterToggles'

type Total = { current: number; total: number }

/** Shows the W-Engines of some specialties. */
export function SpecialtyFilter({
  value,
  onChange,
  totals,
  showTotals = false,
  allButtonRef,
}: {
  value: SpecialtyKey[]
  onChange: (value: SpecialtyKey[]) => void
  totals: Record<SpecialtyKey, Total>
  /** Shows the totals as well as reading them out. */
  showTotals?: boolean
  allButtonRef?: Ref<HTMLButtonElement>
}) {
  const { t } = useTranslation('page_wengine')
  const name = (key: SpecialtyKey) => t(`specialty.${key}`)
  return (
    <FilterToggles
      label={t('specialty.label')}
      all={{
        label: t('specialty.allLabel'),
        text: t('specialty.all'),
        ref: allButtonRef,
      }}
      keys={allSpecialtyKeys}
      value={value}
      onChange={onChange}
      itemTitle={name}
      itemLabel={(key) =>
        t('specialty.count', { name: name(key), ...totals[key] })
      }
      itemClassName="px-2"
    >
      {(key) => {
        const { current, total } = totals[key]
        return (
          <>
            <img
              alt=""
              loading="lazy"
              decoding="async"
              src={specialtyDefIcon(key)}
              style={{ width: 22, height: 22 }}
            />
            {showTotals && (current === total ? total : `${current}/${total}`)}
          </>
        )
      }}
    </FilterToggles>
  )
}
