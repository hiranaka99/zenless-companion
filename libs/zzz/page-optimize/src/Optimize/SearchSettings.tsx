import { useDataManagerBase } from '@zenless-companion/common/database-ui'
import { getUnitStr, range } from '@zenless-companion/common/util'
import {
  allSpecialtyKeys,
  type DiscSetKey,
  discMaxLevel,
  discSlotToMainStatKeys,
  wengineMaxLevel,
} from '@zenless-companion/zzz/consts'
import {
  maxBuildsToShowList,
  teamCharacterKeys,
} from '@zenless-companion/zzz/db'
import {
  OptConfigContext,
  OptConfigProvider,
  useCharacterContext,
  useDatabaseContext,
  useProtectedAgents,
  useTargetSetting,
  useTeamSlice,
} from '@zenless-companion/zzz/db-ui'
import { useSetupOwner } from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Label } from '@zenless-companion/zzz/kit/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@zenless-companion/zzz/kit/select'
import { COMMAND_BAR_BOTTOM } from '@zenless-companion/zzz/ui/command-bar'
import type { TFunction } from 'i18next'
import { ArrowDownIcon } from 'lucide-react'
import {
  type ComponentProps,
  type ReactNode,
  Suspense,
  useContext,
  useId,
  useMemo,
} from 'react'
import { useTranslation } from 'react-i18next'
import { countDiscSets } from '../assumptions'
import { searchControlsId } from '../optimizeSections'
import { SettingRow } from '../SettingRow'
import { TargetChoiceContext, useTargetAgent } from '../targetChoice'
import { DiscSetFilter } from './DiscSetFilter'
import { isActiveFor, RestoreDefaults } from './FilterControls'
import { shortStat } from './format'
import { KeepGear } from './KeepGear'
import { LevelFilter } from './LevelFilter'
import { MainStatFilter } from './MainStatFilter'
import {
  SecondStatFilter,
  useSecondStat,
  useSecondStatLabel,
} from './SecondStat'
import { SetConditionals } from './SetConditionals'
import { StatLimits } from './StatLimits'
import {
  type SearchSetting,
  settingId,
  setWorkers,
  useWorkers,
} from './settings'
import { statLimitLabel } from './statLimits'
import {
  settingToWiden,
  useOptConfigId,
  useSearchedGear,
} from './useSearchedGear'
import { WengineFilter } from './WengineFilter'

/** Count restricted rows, not each slot, set or individual stat limit. */
export function GearFiltersJump() {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const filters = useDataManagerBase(database.optConfigs, useOptConfigId())
  const { issue, agent } = useContext(TargetChoiceContext)
  const { key } = useCharacterContext()!
  const squad = useTeamSlice(agent ?? key, teamCharacterKeys)
  const protectedAgents = useProtectedAgents()
  if (!filters || issue) return null
  const active = [
    (!filters.allowRainbow ||
      filters.setFilter2.length ||
      filters.setFilter4.length) &&
      t('searchSettings.sets'),
    (['4', '5', '6'] as const).some(
      (slot) =>
        filters[`slot${slot}`].length < discSlotToMainStatKeys[slot].length
    ) && t('searchSettings.mainStats'),
    filters.statFilters.some(({ disabled }) => !disabled) &&
      t('searchSettings.limits'),
    (!filters.useEquipped ||
      (filters.optWengine && !filters.useEquippedWengine) ||
      squad.some((other) => other !== key) ||
      protectedAgents.some((other) => other !== key)) &&
      t('searchSettings.protectedGear'),
    (!filters.optWengine ||
      filters.wlevelLow > 0 ||
      filters.wlevelHigh < wengineMaxLevel ||
      filters.wEngineTypes.length < allSpecialtyKeys.length) &&
      t('searchSettings.wengine'),
    (filters.levelLow > 0 || filters.levelHigh < discMaxLevel.S) &&
      t('searchSettings.levels'),
  ].filter(Boolean)
  return (
    <Button
      variant="link"
      className="-mr-2 px-2"
      aria-controls={searchControlsId}
      title={active.length ? active.join(' · ') : undefined}
      onClick={() => {
        const controls = document.getElementById(searchControlsId)
        const column = controls?.closest('[data-opt-settings]')
        if (!controls || !column) return
        // scrollIntoView would also move the results on the right.
        controls.focus({ preventScroll: true })
        column.scrollTop +=
          controls.getBoundingClientRect().top -
          column.getBoundingClientRect().top
      }}
    >
      {t('searchSettings.gearFilters')}
      {!!active.length && (
        <span className="font-normal text-muted-foreground">
          {t('searchSettings.active', { count: active.length })}
        </span>
      )}
      <ArrowDownIcon aria-hidden />
    </Button>
  )
}

/** What a search can use and has to reach, as one row for each setting. */
export function SearchSettings({ wide = false }: { wide?: boolean }) {
  const optConfigId = useOptConfigId()
  // The page says why, and nothing here would be about the chosen target.
  const { issue } = useContext(TargetChoiceContext)
  if (!optConfigId || issue) return null
  return (
    <OptConfigProvider optConfigId={optConfigId}>
      <SettingRows wide={wide} />
    </OptConfigProvider>
  )
}

export function SettingRows({ wide }: { wide: boolean }) {
  const { t } = useTranslation('page_optimize')
  const targetAgent = useTargetAgent()
  const { key } = useCharacterContext()!
  const { optConfig } = useContext(OptConfigContext)
  const { discs, keepsGear, eligible, missingSlots } = useSearchedGear()
  const { discsBySlot, wengines } = eligible
  const { counts, conditionalSets } = useMemo(
    () => countDiscSets(discsBySlot),
    [discsBySlot]
  )
  const culprit = useMemo(() => {
    const owned = missingSlots.filter((slot) =>
      discs.some(({ slotKey }) => slotKey === slot)
    )
    return (
      !!owned.length && {
        setting: settingToWiden(owned, key, keepsGear, optConfig, discs),
        message: t('searchSettings.missingDiscs', {
          count: owned.length,
          slots: owned.join(', '),
        }),
      }
    )
  }, [missingSlots, discs, key, keepsGear, optConfig, t])
  const problem = (setting: SearchSetting) =>
    culprit && culprit.setting === setting ? culprit.message : undefined
  return (
    <section
      id={searchControlsId}
      tabIndex={-1}
      aria-label={t('searchControls')}
      className="outline-none"
      style={{
        scrollMarginTop: wide ? undefined : `calc(${COMMAND_BAR_BOTTOM} + 8px)`,
      }}
    >
      {wide && (
        <h2 className="pt-6 pb-2 font-display text-3xl text-heading">
          {t('searchSettings.gearFilters')}
        </h2>
      )}
      <SetsRow>
        <DiscSetFilter counts={counts} />
      </SetsRow>
      <MainStatsRow problem={problem('mainStats')}>
        <MainStatFilter discsBySlot={discsBySlot} />
      </MainStatsRow>
      <LimitsRow />
      {targetAgent && (
        <Row
          setting="secondStat"
          label={t('secondStat.title')}
          value={<SecondStatName />}
          editor="inline"
        >
          <SecondStatFilter agent={targetAgent} />
        </Row>
      )}
      <KeepGearRow problem={problem('keepGear')} keepsGear={keepsGear} />
      <WengineRow count={wengines.length}>
        <WengineFilter wengines={wengines} keepsGear={keepsGear} />
      </WengineRow>
      <SetConditionalsRow eligible={conditionalSets} />
      <LevelsRow problem={problem('levels')} />
      <CountRow />
      <div className="border-t pt-2 empty:hidden">
        <RestoreDefaults />
      </div>
    </section>
  )
}

/** Messages next to the results lead here. */
function Row({
  setting,
  ...props
}: { setting: SearchSetting } & ComponentProps<typeof SettingRow>) {
  return (
    <div id={settingId(setting)}>
      <SettingRow {...props} />
    </div>
  )
}

function SetsRow({ children }: { children: ReactNode }) {
  const { t } = useTranslation(['page_optimize', 'discNames_gen'])
  const { setFilter2, setFilter4, allowRainbow } =
    useContext(OptConfigContext).optConfig
  const rule = (pieces: 2 | 4, sets: readonly DiscSetKey[]) =>
    sets.length > 2
      ? t('searchSettings.manySets', { pieces, count: sets.length })
      : t('searchSettings.pieces', {
          pieces,
          sets: sets.map((set) => t(`discNames_gen:${set}`)),
        })
  return (
    <Row
      setting="sets"
      label={t('searchSettings.sets')}
      value={
        setFilter4.length
          ? rule(4, setFilter4)
          : setFilter2.length
            ? t('searchSettings.any4p')
            : t('searchSettings.anySets')
      }
      detail={
        (setFilter2.length || setFilter4.length || allowRainbow) && (
          <>
            {setFilter2.length ? (
              <span className="block">{rule(2, setFilter2)}</span>
            ) : (
              !!setFilter4.length && (
                <span className="block">{t('searchSettings.any2p')}</span>
              )
            )}
            {allowRainbow && t('searchSettings.rainbow')}
          </>
        )
      }
    >
      {children}
    </Row>
  )
}

function MainStatsRow({
  problem,
  children,
}: {
  problem?: string
  children: ReactNode
}) {
  const { t } = useTranslation('page_optimize')
  const { optConfig } = useContext(OptConfigContext)
  return (
    <Row
      setting="mainStats"
      label={t('searchSettings.mainStats')}
      warning={!!problem}
      detail={problem}
      value={
        <span className="grid grid-cols-3 gap-1.5 font-normal text-sm">
          {(['4', '5', '6'] as const).map((slot) => {
            const allowed = optConfig[`slot${slot}`]
            return (
              <span
                key={slot}
                className="rounded-sm border border-input px-2 py-1 leading-snug"
              >
                <span className="block text-[0.8125rem] text-muted-foreground">
                  {t('searchSettings.slot', { slot })}
                </span>{' '}
                {allowed.length === 1
                  ? shortStat(allowed[0])
                  : allowed.length === discSlotToMainStatKeys[slot].length
                    ? t('searchSettings.any')
                    : allowed.length
                      ? t('searchSettings.stats', { count: allowed.length })
                      : t('searchSettings.none')}
              </span>
            )
          })}
        </span>
      }
    >
      {children}
    </Row>
  )
}

function LimitsRow() {
  const { t } = useTranslation('page_optimize')
  const { statFilters } = useContext(OptConfigContext).optConfig
  const active = statFilters.filter(({ disabled }) => !disabled)
  const off = statFilters.length - active.length
  return (
    <Row
      setting="limits"
      label={t('searchSettings.limits')}
      editor="inline"
      detail={!!off && t('searchSettings.off', { count: off })}
      value={
        active.length
          ? active.map(({ tag, value, isMax }, i) => (
              <span key={i} className="block">
                {t(isMax ? 'searchSettings.atMost' : 'searchSettings.atLeast', {
                  stat: statLimitLabel(tag),
                  value: `${value}${getUnitStr(tag.q)}`,
                })}
              </span>
            ))
          : t('searchSettings.none')
      }
    >
      <StatLimits />
    </Row>
  )
}

function SecondStatName() {
  const { t } = useTranslation('page_optimize')
  const stat = useSecondStat()
  const label = useSecondStatLabel()
  return stat ? label(stat) : t('secondStat.none')
}

function KeepGearRow({
  keepsGear,
  problem,
}: {
  keepsGear: readonly string[]
  problem?: string
}) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const { key } = useCharacterContext()!
  const { useEquipped, useEquippedWengine } =
    useContext(OptConfigContext).optConfig
  const agents = [...new Set(keepsGear)].filter((agent) => agent !== key)
  const everyone = !useEquipped && !useEquippedWengine
  return (
    <Row
      setting="keepGear"
      label={t('searchSettings.keepGear')}
      warning={!!problem}
      value={
        everyone
          ? t('searchSettings.everyone')
          : agents.length
            ? t('searchSettings.agents', { count: agents.length })
            : t('searchSettings.nobody')
      }
      detail={
        <>
          {problem && <span className="block">{problem}</span>}{' '}
          {!everyone && (
            <>
              <span className="block">
                {agents.map((agent) => t(`charNames_gen:${agent}`)).join(', ')}
              </span>{' '}
              {!useEquipped && t('searchSettings.allDiscs')}
              {!useEquippedWengine && t('searchSettings.allWengines')}
            </>
          )}
        </>
      }
    >
      <KeepGear />
    </Row>
  )
}

function useActiveConditionals(kind: 'disc' | 'wengine') {
  const { key } = useCharacterContext()!
  const conditionals = useTargetSetting(useSetupOwner()!, 'conditionals')
  return conditionals.filter(isActiveFor(key, kind)).length
}

function levelText(
  t: TFunction<'page_optimize'>,
  low: number,
  high: number,
  top: number
) {
  if (low === 0 && high === top) return t('searchSettings.anyLevel')
  return low === high
    ? t('searchSettings.level', { range: low })
    : t('searchSettings.levelRange', { low, high })
}

function WengineRow({
  count,
  children,
}: {
  count: number
  children: ReactNode
}) {
  const { t } = useTranslation('page_optimize')
  const { t: tw } = useTranslation('page_wengine')
  const { optWengine, wlevelLow, wlevelHigh, wEngineTypes } =
    useContext(OptConfigContext).optConfig
  const conditionals = useActiveConditionals('wengine')
  const details = [
    wEngineTypes.length < allSpecialtyKeys.length &&
      wEngineTypes.map((type) => tw(`specialty.${type}`)).join(', '),
    (wlevelLow !== 0 || wlevelHigh !== wengineMaxLevel) &&
      levelText(t, wlevelLow, wlevelHigh, wengineMaxLevel),
    !!conditionals && t('conditionalsOn', { count: conditionals }),
  ].filter(Boolean)
  return (
    <Row
      setting="wengine"
      label={t('searchSettings.wengine')}
      warning={optWengine && !count}
      value={
        optWengine
          ? t('searchSettings.wengines', { count })
          : t('searchSettings.equippedWengine')
      }
      detail={optWengine && details.join(' · ')}
    >
      {children}
    </Row>
  )
}

function SetConditionalsRow({
  eligible,
}: {
  eligible: ReadonlySet<DiscSetKey>
}) {
  const { t } = useTranslation('page_optimize')
  const count = useActiveConditionals('disc')
  const missing = !count && !!eligible.size
  return (
    <Row
      setting="setConditionals"
      label={t('setConditionals')}
      warning={missing}
      value={
        count ? t('conditionalsOn', { count }) : t('searchSettings.noneOn')
      }
      detail={missing && t('searchSettings.noneOnHelp')}
    >
      <Suspense fallback={null}>
        <SetConditionals eligible={eligible} />
      </Suspense>
    </Row>
  )
}

function LevelsRow({ problem }: { problem?: string }) {
  const { t } = useTranslation('page_optimize')
  const { levelLow, levelHigh } = useContext(OptConfigContext).optConfig
  return (
    <Row
      setting="levels"
      label={t('searchSettings.levels')}
      warning={!!problem}
      detail={problem}
      value={levelText(t, levelLow, levelHigh, discMaxLevel.S)}
      editor="inline"
    >
      <LevelFilter gear="disc" />
    </Row>
  )
}

function CountRow() {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const { optConfigId, optConfig } = useContext(OptConfigContext)
  const workers = useWorkers()
  return (
    <Row
      setting="count"
      label={t('searchSettings.count')}
      value={t('build', { count: optConfig.maxBuildsToShow })}
      editor="inline"
    >
      <div className="flex flex-col gap-4">
        <NumberSelect
          label={t('buildLimit')}
          help={t('buildDropdownDesc')}
          value={optConfig.maxBuildsToShow}
          options={maxBuildsToShowList}
          text={(count) => t('build', { count })}
          onChange={(maxBuildsToShow) =>
            database.optConfigs.set(optConfigId, { maxBuildsToShow })
          }
        />
        <NumberSelect
          label={t('workers')}
          value={workers}
          options={range(1, navigator.hardwareConcurrency || 8)}
          text={(count) => t('worker', { count })}
          onChange={setWorkers}
        />
      </div>
    </Row>
  )
}

function NumberSelect<Option extends number>({
  label,
  help,
  value,
  options,
  text,
  onChange,
}: {
  label: string
  help?: string
  value: Option
  options: readonly Option[]
  text: (option: Option) => string
  onChange: (option: Option) => void
}) {
  const id = useId()
  return (
    <div className="grid justify-items-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={String(value)}
        onValueChange={(next) => {
          const option = options.find((option) => String(option) === next)
          if (option !== undefined) onChange(option)
        }}
      >
        <SelectTrigger id={id} className="h-11! md:h-9!">
          <SelectValue />
        </SelectTrigger>
        <SelectContent aria-label={label}>
          {options.map((option) => (
            <SelectItem
              key={option}
              value={String(option)}
              className="min-h-11 md:min-h-8"
            >
              {text(option)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {help && <p className="text-muted-foreground text-sm">{help}</p>}
    </div>
  )
}
