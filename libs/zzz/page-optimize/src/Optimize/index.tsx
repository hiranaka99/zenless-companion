import { useDataManagerBase } from '@zenless-companion/common/database-ui'
import { groupedValue } from '@zenless-companion/common/util'
import { allDiscSlotKeys } from '@zenless-companion/zzz/consts'
import { activeConditionals, wornGear } from '@zenless-companion/zzz/db'
import {
  OptConfigContext,
  useCharacterContext,
  useDatabaseContext,
  useOutdated,
  useTargetSetting,
  useTeamSlice,
} from '@zenless-companion/zzz/db-ui'
import { hasConditionals } from '@zenless-companion/zzz/formula/conditionals'
import { isAbilityDim, isDmgQ } from '@zenless-companion/zzz/formula/meta'
import {
  AriaAbloomStatus,
  hitFrames,
  OrdinaryLuminizeEstimate,
  OrdinaryLuminizeStatus,
  SetupOwnerTag,
  TeamEntriesContext,
  targetFrames,
  targetMetricKey,
  targetUnit,
  useEquippedOptTargetValue,
  useLuminizeTargetNotices,
  useResolvedOptTarget,
  useSetupOwner,
  useZzzCalcContext,
} from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Progress } from '@zenless-companion/zzz/kit/progress'
import { cn } from 'cn'
import { ChevronDownIcon, RotateCcwIcon } from 'lucide-react'
import {
  memo,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Trans, useTranslation } from 'react-i18next'
import type { OptTargetHandle } from '../OptTargetRow'
import { useTargetName } from '../OptTargetRow/useTargetHits'
import {
  focusSearchControls,
  revealSearchFeedback,
  searchButtonId,
  searchFeedbackClass,
} from '../optimizeSections'
import type { SearchSnapshot } from '../search'
import { ResultsContent, TabContent } from '../TabContent'
import { TargetTile } from '../TargetTile'
import {
  TargetChoiceContext,
  useAgentMetric,
  useTargetAgent,
  useTargetId,
} from '../targetChoice'
import { useSearch, useSearchState } from '../useSearch'
import { GearArt, GearNames, useWornPieces } from './BuildGear'
import { BuildLists } from './BuildLists'
import { CurrentKeyStats } from './BuildSummary'
import { CurrentMetric } from './CurrentScore'
import { EquipConfirmation } from './EquipBuild'
import { GearEffectWarning } from './GearEffect'
import { CurrentHits } from './HitShares'
import { HitWarnings } from './HitWarnings'
import { Notice } from './Notice'
import { SearchAssumptions } from './SearchAssumptions'
import { NoMatchingBuilds, SearchRequirements } from './SearchRequirements'
import { SettingRows } from './SearchSettings'
import { compactCount, LongSearchWarning } from './SearchSize'
import { EquippedSecondStat, useSecondStat } from './SecondStat'
import { openSetting, useWorkers } from './settings'
import { UpgradeCandidates } from './UpgradeCandidates'
import { useBangbooEffect } from './useBangbooEffect'
import { useSearchedGear } from './useSearchedGear'
import { WhatWouldHelp } from './WhatWouldHelp'

type OptimizeProps = {
  active: boolean
  wide: boolean
  targetRef: RefObject<OptTargetHandle | null>
  openSetup: (section: string) => void
}

// Changing the target rerenders Results, but the filters follow their own inputs.
const MobileSearchSettings = memo(SettingRows)

export function Optimize(props: OptimizeProps) {
  const running = useSearchState((state) => state.status === 'running')
  const { optConfigId } = useContext(OptConfigContext)
  // The page says why, and nothing here would be about the chosen target.
  const { issue } = useContext(TargetChoiceContext)

  if (!optConfigId || issue) return null
  const active = props.active || running
  return (
    // Keep the subscription while running, even on Setup. Otherwise edits on
    // Setup can wait for the results and filters to become visible again.
    <TabContent active={active}>{active && <Results {...props} />}</TabContent>
  )
}

function Results({ wide, active, targetRef, openSetup }: OptimizeProps) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen', 'ui'])
  const { database } = useDatabaseContext()
  const calc = useZzzCalcContext()
  const { key: characterKey } = useCharacterContext()!
  const owner = useSetupOwner()!
  const targetAgent = useTargetAgent()
  const secondStat = useSecondStat()
  const resolvedTarget = useResolvedOptTarget()
  const { ref, hits, several, available } = resolvedTarget
  const team = useContext(TeamEntriesContext)!
  const search = useSearch()
  const status = useSearchState((state) => state.status)
  const failure = useSearchState((state) => state.failure)
  const outdated = useOutdated()
  const results = useSearchState((state) => state.results)
  const current = useSearchState((state) => state.current)
  const limits = useSearchState((state) => state.limits)
  const missingInput = useSearchState((state) => state.ready === false)
  const hitMode = useTargetSetting(owner, 'critMode')
  const targetName = useTargetName()
  const conditionals = useTeamSlice(owner, activeConditionals)
  const bangboo = useBangbooEffect()
  const luminizeNotices = useLuminizeTargetNotices()
  const perfectPitch = hits.filter(
    ({ ref }) => ref?.sheet === 'Aria' && ref.name === 'perfectPitchAbloomDmg'
  )
  const numWorkers = useWorkers()
  const { optConfig, optConfigId } = useContext(OptConfigContext)
  const gear = useSearchedGear()
  const { discsBySlot, wengines: filteredWengines } = gear.eligible
  const generatedBuildList = useDataManagerBase(
    database.generatedBuildList,
    optConfig.generatedBuildListId ?? ''
  )
  const target = useMemo(
    () => targetFrames(resolvedTarget, filteredWengines, characterKey),
    [resolvedTarget, filteredWengines, characterKey]
  )
  const targetHitFrames = useMemo(
    () => hitFrames(resolvedTarget, filteredWengines, characterKey),
    [resolvedTarget, filteredWengines, characterKey]
  )
  const wengineConditionals = useMemo(
    () => filteredWengines.some(({ key }) => hasConditionals(key)),
    [filteredWengines]
  )
  const setConditionals = gear.conditionalSets.size > 0
  // A teammate's target leaves only those of the gear on this page.
  const openSetConditionals = useCallback(
    () =>
      targetAgent ? openSetting('setConditionals') : openSetup('Conditionals'),
    [targetAgent, openSetup]
  )
  const targetId = useTargetId()
  // Usually a hit without this multiplier, which scores 0 with any gear. Only
  // warn: other gear can raise the rest, such as RES Ignore on an immune enemy.
  const equippedValue = useEquippedOptTargetValue()
  const zeroTarget =
    !several &&
    !!ref &&
    (isDmgQ(ref.dim) || isAbilityDim(ref.dim)) &&
    equippedValue === 0
  // `HitWarnings` explains it for several hits. Nothing does for a stat.
  const zeroExplained = zeroTarget || (several && equippedValue === 0)

  // Before paint, so an edit never shows a search or results it has outdated.
  useLayoutEffect(() => {
    search.setInputs({
      targetAgent,
      secondStat,
      hitMode,
      conditionals,
      bangboo,
      target,
      optConfigId,
      filters: optConfig,
      team,
      wengines: filteredWengines,
      discsBySlot,
      protectedAgents: gear.protectedAgents,
      numWorkers,
      calc,
      hits: resolvedTarget.list,
      hitFrames: targetHitFrames,
      targetName,
      targetLabel: () => targetRef.current?.getLabel(),
    })
  }, [
    search,
    targetAgent,
    secondStat,
    hitMode,
    conditionals,
    bangboo,
    target,
    optConfigId,
    optConfig,
    team,
    filteredWengines,
    discsBySlot,
    gear.protectedAgents,
    numWorkers,
    calc,
    resolvedTarget.list,
    targetHitFrames,
    targetName,
    targetRef,
    // An import can replace the last search without changing its inputs.
    generatedBuildList,
  ])
  // Hidden behind the Setup tab, this no longer hears about edits.
  useLayoutEffect(() => () => search.setInputs(undefined), [search])

  const showResults = (!ref || available) && !!generatedBuildList?.builds.length
  const heading = t(
    !showResults
      ? 'results.yourGear'
      : !current
        ? 'results.previous'
        : generatedBuildList?.partial
          ? 'results.partial'
          : equippedValue !== undefined &&
              generatedBuildList.builds[0].value < equippedValue
            ? 'results.filteredBest'
            : 'results.best'
  )

  // Phones put the results below the filters, out of sight.
  const summary = useRef<HTMLDivElement>(null)
  const shown = useRef(results)
  useEffect(() => {
    if (!active || !results || shown.current === results || !summary.current)
      return
    shown.current = results
    // Continue from the summary to Search details on Tab. Leave players who
    // moved on to another control while the solver worked where they are.
    const fromButton = document.activeElement?.id === searchButtonId
    if (fromButton || document.activeElement === document.body)
      revealSearchFeedback(
        summary.current,
        fromButton,
        summary.current.parentElement?.querySelector<HTMLElement>(
          '[data-result-start]'
        )
      )
  }, [active, results])

  const running = status === 'running'
  const targetMessage =
    !available && luminizeNotices.showSourceStatus ? (
      <SetupOwnerTag>
        <OrdinaryLuminizeStatus />
      </SetupOwnerTag>
    ) : !available && perfectPitch.length ? (
      <SetupOwnerTag>
        <AriaAbloomStatus />
      </SetupOwnerTag>
    ) : !available || !calc ? (
      targetAgent ? (
        t('targetAgent.unavailable', {
          agent: t(`charNames_gen:${targetAgent}`),
        })
      ) : (
        t(ref ? 'inactiveTarget' : 'missingTarget')
      )
    ) : null

  const requirements = missingInput && (
    <SearchRequirements
      targetRef={targetRef}
      targetMessage={targetMessage}
      squad={team.members}
      gear={gear}
      openSetup={openSetup}
    />
  )

  const content = (
    <div className="flex min-w-0 flex-col gap-3">
      {/* On a phone the remedy belongs before the long list of filters. */}
      {!wide && requirements}
      {!wide && (
        <TabContent active={active}>
          <MobileSearchSettings wide={false} />
        </TabContent>
      )}
      <section aria-label={heading} className="flex flex-col gap-4">
        {/* Setup has the one for the own target, and WornGear shows the same. */}
        {targetAgent && showResults && <TargetTile />}
        <div
          ref={summary}
          tabIndex={-1}
          className={cn(
            'flex flex-wrap items-baseline gap-x-4',
            searchFeedbackClass
          )}
        >
          <h2 className="font-display text-[2.75rem] text-heading leading-none">
            {heading}
          </h2>
          {current && results && <SearchSummary {...results} />}
        </div>
        {/* HitWarnings covers individual hits, requirements the whole target. */}
        {!!perfectPitch.length &&
          perfectPitch.every(({ available }) => available) && (
            <SetupOwnerTag>
              <AriaAbloomStatus />
            </SetupOwnerTag>
          )}
        {luminizeNotices.showEstimate && <OrdinaryLuminizeEstimate />}
        {wide && requirements}
        {zeroTarget && (
          <Notice>{t('zeroTarget', { metric: t(`metric.${ref.dim}`) })}</Notice>
        )}
        <HitWarnings sourceStatus={luminizeNotices.showSourceStatus} />
        {targetAgent && target && !missingInput && !zeroExplained && (
          <GearEffectWarning
            key={targetId}
            agent={targetAgent}
            target={target}
            filters={optConfig}
            wengines={filteredWengines}
            discsBySlot={discsBySlot}
            setConditionals={setConditionals}
          />
        )}
        {!running && (
          <LongSearchWarning
            wengines={filteredWengines}
            discsBySlot={discsBySlot}
          />
        )}
        {failure && !(outdated && failure === 'searchSaveFailed') && (
          <Notice
            action={
              failure === 'searchLoadFailed' && (
                <Button
                  variant="outline"
                  className="h-11 md:h-9"
                  onClick={() => location.reload()}
                >
                  <RotateCcwIcon />
                  {t('ui:error.reload')}
                </Button>
              )
            }
          >
            {t(failure)}
          </Notice>
        )}
        <ProgressIndicator />
        <EquipConfirmation builds={generatedBuildList?.builds} />
        <BuildLists
          current={current}
          results={showResults ? generatedBuildList : undefined}
          // The settings are next to the results otherwise.
          assumptions={
            (!wide || targetAgent) && (
              <SearchAssumptions
                critMode={hitMode}
                conditionals={conditionals}
                bangboo={bangboo}
                wengineConditionals={wengineConditionals}
                setConditionals={setConditionals}
                openSetup={openSetup}
                openSetConditionals={openSetConditionals}
                openHits={() => targetRef.current?.click()}
              />
            )
          }
        >
          {(!ref || available) &&
            (current ? (
              <NoMatchingBuilds limits={limits} />
            ) : (
              !running &&
              !failure && (
                <p aria-live="polite" className="sr-only">
                  {t(missingInput ? 'beforeSearch' : 'readyToSearch')}
                </p>
              )
            ))}
          <WornGear hideOwnValue={wide} />
        </BuildLists>
      </section>
      <div className="mt-7">
        <UpgradeCandidates targetRef={targetRef} openSetup={openSetup} />
        <WhatWouldHelp targetRef={targetRef} openSetup={openSetup} />
      </div>
    </div>
  )
  return <ResultsContent>{content}</ResultsContent>
}

/** What a search has to beat, until there are results. */
function WornGear({
  hideOwnValue,
}: {
  /** The tile next to it has the value of the Agent's own target. */
  hideOwnValue: boolean
}) {
  const { t } = useTranslation('page_optimize')
  const targetAgent = useTargetAgent()
  const target = useResolvedOptTarget()
  const value = useEquippedOptTargetValue()
  const pieces = useWornPieces()
  const worn = wornGear(useCharacterContext()!)
  if (!worn.wengineId && !allDiscSlotKeys.some((slot) => worn.discIds[slot]))
    return <p className="text-muted-foreground">{t('results.noGear')}</p>
  return (
    <div className="@container/builds">
      <div className="flex flex-col gap-4 rounded-xl bg-card px-4 py-5 @3xl/builds:px-6">
        {!(hideOwnValue && !targetAgent) &&
          value !== undefined &&
          Number.isFinite(value) && (
            <p className="flex flex-wrap items-baseline gap-x-2">
              <strong className="font-display font-normal text-6xl text-heading leading-[0.9]">
                {groupedValue(value, targetUnit(target))}
              </strong>{' '}
              <span className="text-muted-foreground">
                <CurrentMetric />
              </span>
            </p>
          )}
        <GearArt {...pieces} />
        {targetAgent ? (
          <>
            <EquippedSecondStat />
            <CurrentHits />
          </>
        ) : (
          <CurrentKeyStats />
        )}
        <div className="text-muted-foreground text-sm">
          <GearNames {...pieces} />
        </div>
      </div>
    </div>
  )
}

function SearchSummary({
  count,
  computed,
  skipped,
}: NonNullable<SearchSnapshot['results']>) {
  const { t } = useTranslation('page_optimize')
  const [expanded, setExpanded] = useState(false)
  return (
    <>
      <p role="status" className="sr-only">
        {t('buildsFound', { count })}
      </p>
      <Button
        variant="ghost"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        className="-ml-3 h-11 text-muted-foreground md:h-9"
      >
        {t('searchDetails')}
        <ChevronDownIcon
          className={cn('transition-transform', expanded && 'rotate-180')}
        />
      </Button>
      {expanded && (
        <div className="basis-full pt-2 text-sm">
          <p>
            <Trans
              t={t}
              i18nKey="computed"
              values={{ total: computed.toLocaleString() }}
            />
          </p>
          <p>
            <Trans
              t={t}
              i18nKey="skipped"
              values={{ total: skipped.toLocaleString() }}
            />
          </p>
        </div>
      )}
    </>
  )
}

const duration = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** Apart from the panel, as progress must not render the filters again. */
function ProgressIndicator() {
  const running = useSearchState((state) => state.status === 'running')
  return running && <RunningProgress />
}

function RunningProgress() {
  const search = useSearch()
  const progress = useSearchState((state) => state.progress)
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const start = Date.now()
    const timer = setInterval(
      () => setSeconds(Math.floor((Date.now() - start) / 1000)),
      1000
    )
    return () => clearInterval(timer)
  }, [])
  const processed = progress ? progress.computed + progress.skipped : 0
  const percent = progress?.total ? (processed / progress.total) * 100 : 0
  const best = progress?.best
  const agentMetric = useAgentMetric()
  const agent = useTargetAgent()
  const target = useResolvedOptTarget()
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-card px-4 py-5 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        {best !== undefined && (
          <p className="[&_strong]:block [&_strong]:font-display [&_strong]:font-normal [&_strong]:text-6xl [&_strong]:text-heading [&_strong]:leading-none">
            <Trans
              t={t}
              i18nKey={agent ? 'bestSoFarFor' : 'bestSoFar'}
              values={{
                value: groupedValue(best),
                ...(agent && {
                  metric: agentMetric(
                    t([targetMetricKey(target), 'unknownMetric']),
                    agent
                  ),
                }),
              }}
            />
          </p>
        )}
        {best !== undefined && (
          <Button
            variant="outline"
            className="h-11 md:h-10"
            onClick={() => {
              search.stop()
              focusSearchControls()
            }}
          >
            {t('stopSearch')}
          </Button>
        )}
      </div>
      <Progress
        aria-label={t(progress ? 'searchProgress' : 'preparingSearch')}
        value={progress?.total ? percent : null}
        className={cn(
          'motion-reduce:*:transition-none',
          !progress?.total && 'animate-pulse motion-reduce:animate-none'
        )}
      />
      <p className="text-muted-foreground">
        {progress ? (
          <Trans
            t={t}
            i18nKey="processed"
            values={{
              percent: Math.floor(percent),
              total: compactCount(progress.total),
            }}
          />
        ) : (
          t('preparingSearch')
        )}
        {seconds > 0 && ` · ${t('elapsed', { time: duration(seconds) })}`}
      </p>
    </div>
  )
}
