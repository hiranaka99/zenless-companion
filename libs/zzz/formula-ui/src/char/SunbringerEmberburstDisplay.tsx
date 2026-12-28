import { ImgIcon } from '@zenless-companion/common/ui'
import type {
  IConditionalData,
  INumConditionalData,
} from '@zenless-companion/game-opt/engine'
import { TagContext } from '@zenless-companion/game-opt/formula-ui'
import {
  ConditionalValuesContext,
  FieldDisplayList,
  NumberField,
  TagFieldDisplay,
} from '@zenless-companion/game-opt/sheet-ui'
import {
  commonDefIcon,
  mindscapeDefIcon,
} from '@zenless-companion/zzz/assets/common'
import type { CharacterKey, SkillKey } from '@zenless-companion/zzz/consts'
import { allSkillKeys } from '@zenless-companion/zzz/consts'
import { useCharacterContext } from '@zenless-companion/zzz/db-ui'
import * as Sunbringer from '@zenless-companion/zzz/formula/meta/char/Sunbringer'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  RadioGroup,
  RadioGroupItem,
} from '@zenless-companion/zzz/kit/radio-group'
import dm from '@zenless-companion/zzz/stats/char/Sunbringer'
import { cn } from 'cn'
import { MinusIcon, PlusIcon, RotateCcwIcon } from 'lucide-react'
import type { KeyboardEvent, ReactNode } from 'react'
import { useContext, useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useSetConditionals } from '../hooks/useSetConditionals'
import { useSheetSettings } from '../hooks/useSheetSettings'
import { CharMechanicsSectionHeader } from '../optPanelSections'
import { st, trans } from '../util'
import type { EmbermarkUses } from './sunbringerEmberburst'
import {
  sunbringerEmberburstField,
  sunbringerEmbermarkUses,
  sunbringerM4BonusAbilities,
} from './sunbringerEmberburst'

const key: CharacterKey = 'Sunbringer'
const cond = Sunbringer.conditionals
const [, ch] = trans('char', key)
const ui = (strKey: string, values?: Record<string, string | number>) =>
  ch(`emberburstUi.${strKey}`, values)

/** Every input of the panel, for "Reset" */
const allInputNames = new Set([
  ...sunbringerEmbermarkUses.map(({ metadata }) => metadata.name),
  cond.maimInstances.name,
  cond.teammateMaimDmg.name,
  cond.devoteesPhantom.name,
])

const coreUses = sunbringerEmbermarkUses.filter(({ m2 }) => !m2)
const m2UsesBySkill = allSkillKeys
  .map((skill) => ({
    skill,
    uses: sunbringerEmbermarkUses.filter(
      (use) => use.m2 && use.skill === skill
    ),
  }))
  .filter(({ uses }) => uses.length)

const toPercent = (decimal: number) => Math.round(decimal * 100)

function useConditionalValue({ sheet, name }: IConditionalData) {
  const { src } = useContext(TagContext)
  const { value, set } = useSheetSettings(sheet, { src, dst: null })
  return [value(name), (next: number) => set(name, next)] as const
}

/**
 * The inputs of Sunbringer's Emberburst DMG: how often each skill builds up Embermark
 * between two Emberbursts, grouped by where the Embermark comes from
 */
export function SunbringerEmberburstDisplay() {
  const { mindscape } = useCharacterContext()!
  const conditionals = useContext(ConditionalValuesContext)
  const setConditionals = useSetConditionals(key)
  const { src } = useContext(TagContext)

  const filledInputs = conditionals.filter(
    (c) =>
      c.sheet === key &&
      c.src === src &&
      c.condValue &&
      allInputNames.has(c.condKey)
  )
  function reset() {
    setConditionals(filledInputs.map((input) => ({ ...input, condValue: 0 })))
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-lg bg-card px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <p className="max-w-[72ch] flex-[1_1_16rem] text-pretty text-muted-foreground text-sm">
            {ui('desc')}
          </p>
          <Button
            variant="outline"
            disabled={!filledInputs.length}
            onClick={reset}
            className="ml-auto pointer-coarse:h-11"
          >
            <RotateCcwIcon />
            {ui('reset')}
          </Button>
        </div>
        <div className="mt-2 border-t pt-1">
          <FieldDisplayList>
            <TagFieldDisplay
              field={sunbringerEmberburstField}
              showZero
              rowClassName="py-2 font-semibold text-base text-heading"
            />
          </FieldDisplayList>
        </div>
        {mindscape >= 2 && (
          <ul className="flex flex-col gap-0.5 text-muted-foreground text-sm">
            <li>{ui('m2Note', { pct: toPercent(dm.m2.embermark_bonus_) })}</li>
            {mindscape >= 6 && (
              <li>{ui('m6Note', { pct: toPercent(dm.m6.embermark_) })}</li>
            )}
          </ul>
        )}
      </section>

      <section className="rounded-lg bg-card px-4 py-3">
        <CharMechanicsSectionHeader
          wrap
          iconSrc={commonDefIcon('coreFlat')}
          title={ui('corePassive')}
        />
        <GroupGrid>
          <InputGroup
            title={ui('skills')}
            detail={ui('share', {
              pct: toPercent(dm.core.embermark_skill_),
            })}
          >
            {coreUses.map((uses) => (
              <UsesRow key={uses.metadata.name} uses={uses} />
            ))}
          </InputGroup>
          <InputGroup
            title={ui('maim')}
            detail={ui('share', { pct: toPercent(dm.core.embermark_maim_) })}
          >
            <NumberRow
              label={ui('maimInstances')}
              metadata={cond.maimInstances}
            />
            <NumberRow
              label={ui('teammateMaimDmg')}
              metadata={cond.teammateMaimDmg}
            />
          </InputGroup>
          {mindscape >= 4 && (
            <InputGroup
              iconSrc={mindscapeDefIcon(4)}
              title={ui('m4')}
              detail={ui('m4Share', {
                pct: toPercent(dm.m4.embermark_bonus_),
              })}
            >
              <M4BonusPicker />
            </InputGroup>
          )}
        </GroupGrid>
      </section>

      {mindscape >= 2 ? (
        <section className="rounded-lg bg-card px-4 py-3">
          <CharMechanicsSectionHeader
            wrap
            iconSrc={mindscapeDefIcon(2)}
            title={ui('m2')}
            detail={ui('m2Detail', { pct: toPercent(dm.m2.embermark_) })}
          />
          <GroupColumns>
            {m2UsesBySkill.map(({ skill, uses }) => (
              <InputGroup
                key={skill}
                iconSrc={commonDefIcon(`${skill}Flat`)}
                title={st(`skills.${skill}`)}
              >
                {uses.map((uses) => (
                  <UsesRow key={uses.metadata.name} uses={uses} />
                ))}
              </InputGroup>
            ))}
          </GroupColumns>
        </section>
      ) : (
        <p className="flex items-center gap-2 px-4 text-muted-foreground text-sm">
          <ImgIcon src={mindscapeDefIcon(2)} size={1.25} alt="" />
          {ui('m2Locked', { pct: toPercent(dm.m2.embermark_) })}
        </p>
      )}
    </div>
  )
}

/** Lays a few input groups out side by side, sharing the width of the card */
function GroupGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] items-start gap-x-8 gap-y-6 pt-3">
      {children}
    </div>
  )
}

/** Packs many input groups of uneven length into balanced columns, read top to bottom */
function GroupColumns({ children }: { children: ReactNode }) {
  return (
    <div className="columns-2xs gap-x-8 pt-3 [&>section]:break-inside-avoid [&>section]:pb-6">
      {children}
    </div>
  )
}

/** A titled list of input rows */
function InputGroup({
  iconSrc,
  title,
  detail,
  children,
}: {
  iconSrc?: string
  title: ReactNode
  detail?: ReactNode
  children: ReactNode
}) {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="min-w-0 text-sm">
      <div className="flex min-h-7 items-center justify-between gap-3 pb-1">
        <h4
          id={titleId}
          className="flex items-center gap-1.5 font-semibold text-heading"
        >
          {iconSrc && <ImgIcon src={iconSrc} size={1.25} alt="" />}
          {title}
        </h4>
        {detail && (
          <p className="whitespace-nowrap text-muted-foreground">{detail}</p>
        )}
      </div>
      {children}
    </section>
  )
}

/** A label with its control, which drops below the label when there is no room beside it */
function InputRow({
  labelId,
  label,
  children,
}: {
  labelId: string
  label: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-t py-1">
      <div id={labelId} className="min-w-0 flex-[1_1_8rem] text-pretty">
        {label}
      </div>
      <div className="ml-auto shrink-0">{children}</div>
    </div>
  )
}

/** A skill's name, with its kind ("Basic Attack:") toned down so that the name stands out */
function AbilityName({ skill, ability }: { skill: SkillKey; ability: string }) {
  const { t } = useTranslation(`char_${key}_gen`)
  const name = t(`${skill}.${ability}.name`)
  const [, kind, rest] = name.match(/^([^:：]+[:：])\s*(.+)$/) ?? []
  if (!rest) return name
  return (
    <>
      <span className="text-muted-foreground">{kind}</span> {rest}
    </>
  )
}

function UsesRow({
  uses: { skill, ability, metadata },
}: {
  uses: EmbermarkUses
}) {
  return (
    <NumberRow
      label={<AbilityName skill={skill} ability={ability} />}
      metadata={metadata}
    />
  )
}

function NumberRow({
  label,
  metadata,
}: {
  label: ReactNode
  metadata: INumConditionalData
}) {
  const { t } = useTranslation(`char_${key}`)
  const labelId = useId()
  const [value, setValue] = useConditionalValue(metadata)
  const isCount = metadata.int_only
  const filled = value > 0
  const step = (by: number) => setValue(Math.max(metadata.min ?? 0, value + by))
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    step(e.key === 'ArrowUp' ? 1 : -1)
  }

  // The field handles arrow keys, so its buttons stay out of the tab order.
  function stepButton(by: -1 | 1) {
    const fewer = by === -1
    return (
      <button
        type="button"
        tabIndex={-1}
        aria-label={t(fewer ? 'emberburstUi.fewer' : 'emberburstUi.more')}
        aria-describedby={labelId}
        disabled={fewer && !filled}
        onClick={() => step(by)}
        className="grid h-full w-8 shrink-0 place-items-center text-muted-foreground hover:text-heading disabled:pointer-events-none disabled:opacity-40 pointer-coarse:w-11"
      >
        {fewer ? (
          <MinusIcon className="size-4" />
        ) : (
          <PlusIcon className="size-4" />
        )}
      </button>
    )
  }

  return (
    <InputRow labelId={labelId} label={label}>
      <NumberField
        value={value}
        onChange={setValue}
        float={!isCount}
        min={metadata.min}
        aria-labelledby={labelId}
        onKeyDown={isCount ? onKeyDown : undefined}
        start={isCount && stepButton(-1)}
        end={isCount && stepButton(1)}
        className={cn(filled && 'border-heading')}
        // A filled row stands out by weight as well as by colour
        inputClassName={cn(
          isCount ? 'w-8 px-0 text-center' : 'w-24 text-right',
          filled ? 'font-semibold text-heading' : 'text-muted-foreground'
        )}
      />
    </InputRow>
  )
}

/** Which skill gets the one-time Mindscape 4 bonus. Value 0 is "none", and value `i` is `list[i - 1]` */
function M4BonusPicker() {
  const labelId = useId()
  const [value, setValue] = useConditionalValue(cond.devoteesPhantom)
  return (
    <div className="border-t pt-2">
      <p id={labelId} className="text-muted-foreground">
        {ui('m4Label')}
      </p>
      <RadioGroup
        aria-labelledby={labelId}
        value={String(value)}
        onValueChange={(newValue) => setValue(Number(newValue))}
        className="mt-1 gap-0"
      >
        <M4BonusOption value={0} label={ui('m4None')} />
        {cond.devoteesPhantom.list.map((option, index) => (
          <M4BonusOption
            key={option}
            value={index + 1}
            label={<AbilityName {...sunbringerM4BonusAbilities[option]} />}
          />
        ))}
      </RadioGroup>
    </div>
  )
}

function M4BonusOption({ value, label }: { value: number; label: ReactNode }) {
  const id = useId()
  return (
    <div className="flex min-h-9 items-center gap-2.5 pointer-coarse:min-h-11">
      <RadioGroupItem id={id} value={String(value)} />
      <label htmlFor={id} className="flex-1 cursor-pointer py-1">
        {label}
      </label>
    </div>
  )
}
