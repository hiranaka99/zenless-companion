import { getUnitStr } from '@zenless-companion/common/util'
import {
  newStatFilterTag,
  type StatFilter,
  type StatFilters,
  statFilterStatKeys,
  statFilterStatQtKeys,
} from '@zenless-companion/zzz/db'
import {
  OptConfigContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@zenless-companion/zzz/kit/dropdown-menu'
import { Switch } from '@zenless-companion/zzz/kit/switch'
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@zenless-companion/zzz/kit/toggle-group'
import { StatDisplay } from '@zenless-companion/zzz/ui/character'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { memo, useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { NumberField } from '../NumberField'
import { StatAttributeDropdown, ValueTypeDropdown } from '../StatDropdowns'
import { createStatRowKey } from '../StatEditorControls'
import { IconButton } from './IconButton'
import { statLimitLabel } from './statLimits'

/** Leaves out builds with too little or too much of a stat. */
export const StatLimits = memo(function StatLimits() {
  const { t } = useTranslation('page_optimize')
  const {
    optConfigId,
    optConfig: { statFilters },
  } = useContext(OptConfigContext)
  const { database } = useDatabaseContext()
  const save = (statFilters: StatFilters) =>
    database.optConfigs.set(optConfigId, { statFilters })
  const rowKey = createStatRowKey()
  return (
    <div className="flex flex-col items-start gap-3">
      {statFilters.map((filter, index) => (
        <StatLimit
          key={rowKey(filter.tag.q)}
          limit={filter}
          update={(patch) =>
            save(
              statFilters.map((other, i) =>
                i === index ? { ...other, ...patch } : other
              )
            )
          }
          remove={() => save(statFilters.filter((_, i) => i !== index))}
        />
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="h-11 md:h-9">
            <PlusIcon />
            {t('statLimits.add')}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {statFilterStatKeys.map((key) => (
            <DropdownMenuItem
              key={key}
              className="min-h-11 md:min-h-8"
              onSelect={() =>
                save([
                  ...statFilters,
                  {
                    tag: newStatFilterTag(key),
                    value: 0,
                    isMax: false,
                    disabled: false,
                  },
                ])
              }
            >
              <StatDisplay statKey={key} showPercent />
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
})

function StatLimit({
  limit: { tag, value, isMax, disabled },
  update,
  remove,
}: {
  limit: StatFilter
  update: (patch: Partial<StatFilter>) => void
  remove: () => void
}) {
  const { t } = useTranslation('page_optimize')
  const stat = statLimitLabel(tag)
  const unit = getUnitStr(tag.q)
  return (
    <div className="flex w-full flex-col gap-2 border-b pb-3">
      <div className="flex items-center gap-3">
        <Switch
          aria-label={t('statLimits.enable', { stat })}
          checked={!disabled}
          onCheckedChange={(on) => update({ disabled: !on })}
        />
        <span className="min-w-0 font-semibold">
          <StatDisplay statKey={tag.q} />
        </span>
        <IconButton
          label={t('statLimits.delete', { stat })}
          onClick={remove}
          className="ml-auto"
        >
          <Trash2Icon />
        </IconButton>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          type="single"
          variant="outline"
          value={isMax ? 'max' : 'min'}
          onValueChange={(side) => side && update({ isMax: side === 'max' })}
          aria-label={t('statLimits.bound', { stat })}
        >
          {(['min', 'max'] as const).map((side) => (
            <ToggleGroupItem key={side} value={side} className="h-11">
              {t(`statLimits.${side}`)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="flex min-w-24 flex-1 items-center gap-1.5">
          <NumberField
            float
            aria-label={t(isMax ? 'statLimits.maximum' : 'statLimits.minimum', {
              stat: stat + unit,
            })}
            value={value}
            onChange={(value) => update({ value })}
            className="flex-1"
            inputClassName="lg:h-11"
          />
          {unit && <span aria-hidden>{unit}</span>}
        </div>
        <ValueTypeDropdown
          keys={statFilterStatQtKeys}
          stat={stat}
          qt={tag.qt ?? 'final'}
          onChange={(qt) => update({ tag: { ...tag, qt } })}
        />
        {tag.q === 'dmg_' && (
          <StatAttributeDropdown
            tag={tag}
            onChange={(tag) => update({ tag })}
          />
        )}
      </div>
    </div>
  )
}
