import { handleMultiSelect } from '@zenless-companion/common/util'
import { specialtyDefIcon } from '@zenless-companion/zzz/assets/common'
import type { SpecialtyKey } from '@zenless-companion/zzz/consts'
import { allSpecialtyKeys } from '@zenless-companion/zzz/consts'
import { cn } from 'cn'
import { CheckIcon } from 'lucide-react'
import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { useMedia } from '../util/useMedia'
import { FilterToggle, Tally } from './FilterToggle'

const wengineTypeHandler = handleMultiSelect([...allSpecialtyKeys])

export function WengineToggle({
  value,
  totals,
  onChange,
  showAll,
  allButtonRef,
  size,
  fullWidth,
  className,
}: {
  onChange: (value: SpecialtyKey[]) => void
  value: SpecialtyKey[]
  totals: Record<SpecialtyKey, number | { current: number; total: number }>
  showAll?: boolean
  allButtonRef?: Ref<HTMLButtonElement>
  /** A small one has no counts on a phone. */
  size?: 'small'
  fullWidth?: boolean
  className?: string
  /** No longer used. Style it with `className`. */
  sx?: unknown
}) {
  const { t } = useTranslation('page_wengine')
  const wide = useMedia('(min-width: 640px)')
  const allSelected = value.length === allSpecialtyKeys.length
  return (
    // biome-ignore lint/a11y/useSemanticElements: a set of buttons, not a form
    <div
      role="group"
      aria-label={t('specialty.label')}
      className={cn(
        'flex flex-wrap gap-1',
        fullWidth ? 'w-full [&>*]:grow' : 'max-sm:w-full max-sm:[&>*]:grow',
        className
      )}
    >
      {showAll && (
        <FilterToggle
          ref={allButtonRef}
          filtering
          pressed={allSelected}
          aria-label={t('specialty.allLabel')}
          onPressedChange={() => onChange([...allSpecialtyKeys])}
        >
          {allSelected && <CheckIcon />}
          {t('specialty.all')}
        </FilterToggle>
      )}
      {allSpecialtyKeys.map((key) => {
        const name = t(`specialty.${key}`)
        const count = totals[key]
        const { current, total } =
          typeof count === 'number' ? { current: count, total: count } : count
        return (
          <FilterToggle
            key={key}
            title={name}
            aria-label={t('specialty.count', { name, current, total })}
            filtering={!allSelected}
            pressed={value.includes(key)}
            onPressedChange={() => onChange(wengineTypeHandler(value, key))}
          >
            <img src={specialtyDefIcon(key)} alt="" />
            {(wide || size !== 'small') && (
              <Tally>{current === total ? total : `${current}/${total}`}</Tally>
            )}
          </FilterToggle>
        )
      })}
    </div>
  )
}
