import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import {
  allDiscSetKeys,
  type DiscSetKey,
  isDiscSetKey,
} from '@zenless-companion/zzz/consts'
import { Button } from '@zenless-companion/zzz/kit/button'
import { XIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

export function toggle<T>(values: T[], key: T) {
  return values.includes(key)
    ? values.filter((value) => value !== key)
    : [...values, key]
}

export function SetPicker({
  sets,
  placeholder,
  onChange,
}: {
  sets: DiscSetKey[]
  placeholder: string
  onChange: (sets: DiscSetKey[]) => void
}) {
  const { t } = useTranslation(['disc', 'discNames_gen'])
  return (
    <>
      <label className="grid gap-1">
        {t('rules.addSet')}
        <select
          className="h-11 w-full min-w-0 rounded-md border border-input bg-background px-2 focus-visible:ring-2 focus-visible:ring-ring"
          value=""
          onChange={(event) => {
            const key = event.target.value
            if (isDiscSetKey(key)) onChange([...sets, key])
          }}
        >
          <option value="">
            {sets.length ? t('rules.alternative') : placeholder}
          </option>
          {allDiscSetKeys
            .filter((key) => !sets.includes(key))
            .map((key) => (
              <option key={key} value={key}>
                {t(`discNames_gen:${key}`)}
              </option>
            ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-1">
        {sets.map((key) => {
          const set = t(`discNames_gen:${key}`)
          return (
            <Button
              key={key}
              variant="outline"
              className="h-auto min-h-9 max-w-full whitespace-normal py-1 max-md:min-h-11 pointer-coarse:min-h-11"
              aria-label={t('rules.removeSet', { set })}
              onClick={() => onChange(toggle(sets, key))}
            >
              <img src={discDefIcon(key)} alt="" className="size-6 shrink-0" />
              <span className="wrap-anywhere">{set}</span>
              <XIcon />
            </Button>
          )
        })}
      </div>
    </>
  )
}

export function Choices<T extends string>({
  title,
  options,
  selected,
  label,
  name,
  onToggle,
}: {
  title: string
  options: readonly T[]
  selected: T[]
  label: (key: T) => ReactNode
  /** Accessible name, where the label alone depends on the group's title. */
  name?: (key: T) => string
  onToggle: (key: T) => void
}) {
  return (
    <fieldset>
      <legend className="font-medium">{title}</legend>
      <div className="flex flex-wrap gap-x-4">
        {options.map((key) => (
          <label
            key={key}
            className="flex min-h-9 cursor-pointer items-center gap-2 max-md:min-h-11 pointer-coarse:min-h-11"
          >
            <input
              className="size-4 accent-primary"
              type="checkbox"
              aria-label={name?.(key)}
              checked={selected.includes(key)}
              onChange={() => onToggle(key)}
            />
            {label(key)}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
