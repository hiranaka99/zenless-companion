import { clamp } from '@zenless-companion/common/util'
import {
  ambiguousLevel,
  type MilestoneKey,
  maxLevel,
  milestoneLevels,
  milestoneMaxLevel,
} from '@zenless-companion/zzz/consts'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Input } from '@zenless-companion/zzz/kit/input'
import { MenuButton } from '@zenless-companion/zzz/kit/menu-button'
import { ArrowUpDownIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

export function levelSelection(value: number) {
  const level = clamp(value, 1, maxLevel)
  const milestone = milestoneMaxLevel.findIndex(
    (limit) => level <= limit
  ) as MilestoneKey
  return { level, milestone }
}

export type LevelDraft = {
  value: string
  onChange: (value: string) => void
  error?: string
}

/** Without a draft, a typed level counts once the field loses the focus. */
function useOwnDraft(level: number, save: (level: number) => void) {
  const [typed, setTyped] = useState<string>()
  return {
    value: typed ?? String(level),
    onChange: setTyped,
    commit() {
      setTyped(undefined)
      // Without a level to save, such as in an empty field, the old one stays.
      const next = Number.parseInt(typed ?? '')
      if (next > 0 && next !== level) save(next)
    },
  }
}

export function LevelSelect({
  level,
  milestone,
  setBoth,
  draft,
}: {
  level: number
  milestone: MilestoneKey
  setBoth: (action: { level?: number; milestone?: MilestoneKey }) => void
  draft?: LevelDraft
  focusMenu?: boolean
}) {
  const { t } = useTranslation('ui')
  const id = useId()
  const own = useOwnDraft(level, (value) => setBoth(levelSelection(value)))
  const { value, onChange } = draft ?? own
  const error = draft?.error
  function setAscension() {
    const lower = levelSelection(level).milestone
    setBoth({
      level,
      milestone: milestone === lower ? ((lower + 1) as MilestoneKey) : lower,
    })
  }
  const canChangeCap = !error && ambiguousLevel(level)
  const cap = milestoneMaxLevel[milestone]
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-muted-foreground text-sm">
        {t('sortMap.level')}
      </label>
      <div className="flex items-center gap-1">
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={1}
          max={maxLevel}
          value={value}
          aria-invalid={!!error}
          aria-describedby={error && `${id}-error`}
          onFocus={(event) => event.target.select()}
          onChange={(event) => onChange(event.target.value)}
          onBlur={draft ? undefined : own.commit}
          onKeyDown={(event) => {
            if (!draft && event.key === 'Enter') own.commit()
          }}
          className="h-11 w-16 text-center text-base [appearance:textfield] md:text-base [&::-webkit-inner-spin-button]:appearance-none"
        />
        {level < maxLevel && (
          <Button
            variant="ghost"
            disabled={!canChangeCap}
            aria-label={
              draft
                ? t(canChangeCap ? 'changeLevelCap' : 'levelCap', { cap })
                : undefined
            }
            onClick={setAscension}
            className="h-11 gap-1.5 px-2 text-base disabled:opacity-100 disabled:text-muted-foreground"
          >
            / {cap}
            {canChangeCap && <ArrowUpDownIcon className="opacity-60" />}
          </Button>
        )}
        <MenuButton
          aria-label={t('selectlevel')}
          className="size-11 justify-center"
          value={error ? undefined : `${level}/${milestone}`}
          onSelect={(choice) => {
            const [level, milestone] = choice.split('/').map(Number)
            setBoth({ level, milestone: milestone as MilestoneKey })
          }}
          choices={milestoneLevels.map(([lv, as]) => ({
            value: `${lv}/${as}`,
            label:
              lv === milestoneMaxLevel[as]
                ? lv
                : `${lv}/${milestoneMaxLevel[as]}`,
          }))}
        />
      </div>
      {error && (
        <p id={`${id}-error`} className="text-sm">
          {error}
        </p>
      )}
    </div>
  )
}
