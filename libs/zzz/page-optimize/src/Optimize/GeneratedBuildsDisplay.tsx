import { groupedValue, valueString } from '@zenless-companion/common/util'
import { statKeyTextMap } from '@zenless-companion/zzz/consts'
import {
  countStunned,
  type GeneratedBuild,
  type GeneratedBuildList,
  isSameGear,
  planBuildEquip,
  wornGear,
} from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import {
  largestHit,
  targetMetricKey,
  useEquippedOptTargetValue,
} from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { cn } from 'cn'
import {
  BookmarkPlusIcon,
  ChevronDownIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import {
  type ComponentProps,
  type CSSProperties,
  memo,
  type ReactNode,
  Suspense,
  useContext,
  useId,
  useMemo,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  bangbooText,
  countConditionals,
  idleFourPiece,
  stunnedText,
} from '../assumptions'
import { revealSearchFeedback, searchFeedbackClass } from '../optimizeSections'
import { useAgentMetric, useTargetAgent } from '../targetChoice'
import { useSearchState } from '../useSearch'
import { BuildDetails } from './BuildDetails'
import {
  ChangedVsPinned,
  GearArt,
  GearCircles,
  GearNames,
  MainStats,
  useBuildPieces,
} from './BuildGear'
import { BuildRow, DeferredStatsContext } from './BuildRow'
import {
  Comparison,
  changeText,
  DeferredKeyStats,
  KeyStats,
  keyStatsOf,
  type PinnedBuild,
} from './BuildSummary'
import { CurrentScore } from './CurrentScore'
import { EquipBuild, useChangeTexts } from './EquipBuild'
import type { PreviousSearch } from './EquipReview'
import { ResultHits, useCurrentHits } from './HitShares'
import { IconButton } from './IconButton'
import { type Pin, PinButton } from './PinButton'
import { SaveBuild } from './SaveBuild'
import { SecondStatValue, secondStatText } from './SecondStat'
import { savedTime, targetBuildName } from './savedBuildName'
import { openSetting } from './settings'
import { TakenGear } from './TakenGear'

type ListProps = {
  current: boolean
  generatedBuildList: GeneratedBuildList
  pinned?: PinnedBuild
  /** Missing if there is no other build to compare. */
  onPin?: (pin: Pin | undefined) => void
}

const GeneratedBuildsDisplay = memo(function GeneratedBuildsDisplay({
  current,
  generatedBuildList,
  pinned,
  onPin,
}: ListProps) {
  const { t } = useTranslation([
    'page_optimize',
    'charNames_gen',
    'bangbooNames_gen',
  ])
  const agentMetric = useAgentMetric()
  const equippedValue = useEquippedOptTargetValue()
  const running = useSearchState((state) => state.status === 'running')
  const {
    builds,
    target,
    targetLabel,
    hits,
    buildDate,
    partial,
    targetAgent,
    secondStat,
  } = generatedBuildList
  const currentHits = useCurrentHits(generatedBuildList, current)
  const metric = t([
    targetMetricKey({ several: !!hits, ref: target }),
    'unknownMetric',
  ])
  const valueLabel = agentMetric(
    !hits && target?.sheet === 'stat' && targetLabel ? targetLabel : metric,
    targetAgent
  )
  const search = usePreviousSearch(generatedBuildList, metric)
  const previous = current ? undefined : search
  const baseValue =
    current && Number.isFinite(equippedValue) ? equippedValue : undefined
  // An integer and a rounded decimal can display the same value with different trailing zeros.
  const rounded = builds.map(({ value }) => Number(valueString(value)))
  const seconds = builds.map(({ secondValue }) =>
    secondStat && secondValue !== undefined
      ? secondStatText(secondStat, secondValue)
      : undefined
  )
  // Keep the solver's order. Two scores can look the same but still be
  // separated by a second stat, or differ beyond the precision we display.
  const ties = rounded.map((score, i) => {
    const matches = rounded.flatMap((other, j) =>
      score === other && seconds[i] === seconds[j] ? [j] : []
    )
    return matches.length > 1
      ? { first: matches[0], count: matches.length }
      : undefined
  })
  // The stats of this Agent say little about a hit of another one.
  const dims = builds.map((build) =>
    targetAgent ? undefined : scoredDim(generatedBuildList, build)
  )
  // The hit that adds the most can differ, and so do the stats that matter.
  const columns = dims.every((dim) => dim === dims[0])
    ? keyStatsOf(dims[0])
    : []
  // A rank belongs to its Search. Invalidating a missing item must keep an
  // open review mounted so confirmation can report the conflict.
  const [best, ...next] = builds.map((build, i): [string, ResultProps] => [
    `${buildDate}-${i}`,
    {
      build,
      index: i,
      dim: dims[i],
      previous,
      list: generatedBuildList,
      baseValue,
      hits: currentHits?.hits ?? hits,
      baseHits: currentHits?.equipped,
      valueLabel,
      sameScore: rounded.some(
        (value, other) => other !== i && value === rounded[i]
      ),
      tie: ties[i],
      best: builds[0],
      pinned,
      onPin,
    },
  ])
  return (
    <div className="@container/builds flex flex-col gap-4">
      {previous && (
        <p role="status" className="text-muted-foreground">
          {t('previousSearch', { search: previous })}
          {!running && ` ${t('updatePrevious')}`}
        </p>
      )}
      {partial && <p>{t('partialSearch')}</p>}
      <BestBuild key={best[0]} {...best[1]} />
      {!!next.length && (
        <NextBuilds
          tiedWithBest={best[1].tie?.count === builds.length}
          valueLabel={valueLabel}
          gainLabel={
            pinned || baseValue === undefined
              ? t('vsBuild', {
                  name: pinned?.name ?? t('buildNumberInText', { number: 1 }),
                })
              : t('results.gain')
          }
          stats={columns.map((stat) => statKeyTextMap[stat])}
        >
          {next.map(([key, props]) => (
            <NextBuild key={key} {...props} columns={columns.length} />
          ))}
        </NextBuilds>
      )}
    </div>
  )
})
export default GeneratedBuildsDisplay

/** Describes the search that a list came from. */
function usePreviousSearch(
  {
    target,
    targetLabel,
    targetName,
    hits,
    buildDate,
    critMode,
    conditionals,
    bangboo,
    targetAgent,
  }: GeneratedBuildList,
  metric: string
): PreviousSearch {
  const { t } = useTranslation([
    'page_optimize',
    'charNames_gen',
    'bangbooNames_gen',
  ])
  const { key } = useCharacterContext()!
  return useMemo(() => {
    const parts = [targetName ?? targetLabel ?? t('unknownTarget'), metric]
    if (targetAgent) parts.unshift(t(`charNames_gen:${targetAgent}`))
    // Older lists don't say what they assumed.
    if (critMode) parts.push(t('hitMode', { mode: t(`hitModes.${critMode}`) }))
    if (conditionals) {
      const { stunned, setup, wengine, disc } = countConditionals(
        key,
        conditionals
      )
      const each = hits ?? [{}]
      if (countStunned(each, stunned)) parts.push(stunnedText(t, each, stunned))
      parts.push(t('conditionalsOn', { count: setup + wengine + disc }))
    }
    if (bangboo) parts.push(bangbooText(t, bangboo))
    parts.push(savedTime(t, buildDate))
    return parts.join(' · ')
  }, [
    target,
    targetName,
    targetLabel,
    targetAgent,
    t,
    metric,
    critMode,
    conditionals,
    bangboo,
    hits,
    key,
    buildDate,
  ])
}

/** The metric of its hit, or of the one that added the most to the build. */
function scoredDim(
  { target, hits }: GeneratedBuildList,
  { hitValues }: GeneratedBuild
) {
  const largest =
    hits && hitValues && hits[largestHit(hitValues, (i) => !!hits[i].ref)]?.ref
  // Older lists don't say what each hit added.
  return (largest ?? target ?? hits?.find(({ ref }) => ref)?.ref)?.dim
}

type ResultProps = {
  build: GeneratedBuild
  index: number
  /** Its metric, for the stats that matter to it. */
  dim: string | undefined
  valueLabel: string
  /** Another build shows the same score. */
  sameScore: boolean
  /** Another build shows the same score and second stat, if there is one. */
  tie?: { first: number; count: number }
  /** The equipped build's value, while the results still apply to it. */
  baseValue?: number
  best: GeneratedBuild
  pinned?: PinnedBuild
  previous?: PreviousSearch
  list: GeneratedBuildList
  /** Those of the search, if it was for several. */
  hits: ComponentProps<typeof ResultHits>['hits']
  /** What they add to the equipped gear, while the results still apply to it. */
  baseHits: number[] | undefined
  onPin?: (pin: Pin | undefined) => void
}

/** What the best build and the others have in common. */
function useResult({ build, index, list, pinned }: ResultProps) {
  const { t } = useTranslation('page_optimize')
  const { database } = useDatabaseContext()
  const character = useCharacterContext()!
  const pieces = useBuildPieces(build)
  const { discs, wengine } = pieces
  // The plan reads the current incoming and equipped records from the database.
  const plan = useMemo(
    () => planBuildEquip(database, character.key, build),
    [database, character, build, discs, wengine]
  )
  const idleSet = useMemo(
    () => idleFourPiece(character.key, Object.values(discs), list),
    [character.key, discs, list]
  )
  const number = index + 1
  return {
    title: t('buildNumber', { number }),
    name: t('buildNumberInText', { number }),
    pieces,
    plan,
    idleSet,
    /** The build to compare with, if it is another one. */
    other: pinned?.build === build ? undefined : pinned,
  }
}

type Result = ReturnType<typeof useResult>

function ResultActions({
  build,
  index,
  list,
  previous,
  baseValue,
  pinned,
  onPin,
  result: { title, name, plan },
  main = false,
  children,
}: ResultProps & {
  result: Result
  /** Its equip button is the main one of the page. */
  main?: boolean
  children?: ReactNode
}) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const { targetAgent } = list
  return (
    <>
      {onPin && (
        <PinButton
          pin={{ list: 'results', buildDate: list.buildDate, index }}
          name={name}
          isPinned={pinned?.build === build}
          onPin={onPin}
        />
      )}
      <SaveBuild
        gear={build}
        search={list}
        suggestion={
          targetBuildName(
            t,
            list,
            targetAgent && t(`charNames_gen:${targetAgent}`)
          ) ?? title
        }
        button={(open) => (
          <IconButton
            label={t('saveBuild.result', { number: index + 1 })}
            onClick={open}
          >
            <BookmarkPlusIcon />
          </IconButton>
        )}
      />
      {children}
      <EquipBuild
        plan={plan}
        build={build}
        name={name}
        main={main && !previous && !list.partial}
        previous={previous}
        gainAgent={targetAgent}
        gain={
          baseValue === undefined
            ? undefined
            : changeText(build.value, baseValue)
        }
      />
    </>
  )
}

function Hits({ build, hits, previous, list, baseHits, pinned }: ResultProps) {
  const own = useCharacterContext()!.key
  const listAgent = list.targetAgent ?? own
  const usedAgent = useTargetAgent() ?? own
  return (
    <ResultHits
      build={build}
      hits={hits}
      current={!previous}
      agent={listAgent === usedAgent ? undefined : listAgent}
      equipped={baseHits}
      pinned={pinned}
    />
  )
}

/** Against a build of the same search, or for the target of now. */
function VsPinned({
  build,
  pinned,
  previous,
  labelClass,
}: Pick<ResultProps, 'build' | 'previous'> & {
  pinned: PinnedBuild
  labelClass?: string
}) {
  const { t } = useTranslation('page_optimize')
  if (pinned.value === undefined)
    // The scores of a search don't compare with a saved build's.
    return <CurrentScore pinned={pinned} show={previous ? 'now' : 'change'} />
  return (
    <Comparison
      value={build.value}
      base={pinned.value}
      label={t('vsBuild', { name: pinned.name })}
      labelClass={labelClass}
    />
  )
}

/** Keep focus on Compare while bringing the first changed stats into view. */
function revealComparison(panel: HTMLDivElement | null) {
  if (panel) revealSearchFeedback(panel, false, 160)
}

const BestBuild = memo(function BestBuild(props: ResultProps) {
  const { build, dim, valueLabel, tie, baseValue, previous, list } = props
  const { t } = useTranslation('page_optimize')
  const result = useResult(props)
  const { title, name, pieces, plan, idleSet, other } = result
  const { change } = useChangeTexts(plan)
  const detailsId = useId()
  const [expanded, setExpanded] = useState(false)
  const content = (
    <div
      data-slot="build"
      className="rounded-xl bg-card px-4 py-5 @3xl/builds:px-6"
    >
      <fieldset aria-label={title} className="min-w-0 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
          <div className="min-w-0 space-y-2 @3xl/builds:flex-1">
            <div className="flex min-w-0 flex-wrap items-end gap-x-7 gap-y-2">
              <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 [overflow-wrap:anywhere]">
                <span className="sr-only">
                  {title}: {valueLabel}{' '}
                </span>
                <strong className="font-display font-normal text-7xl text-heading leading-[0.9]">
                  {groupedValue(build.value)}
                </strong>
                <span aria-hidden className="text-muted-foreground">
                  {valueLabel}
                </span>
              </p>
              <div className="min-w-0">
                {other ? (
                  <VsPinned build={build} pinned={other} previous={previous} />
                ) : (
                  !props.pinned &&
                  baseValue !== undefined && (
                    <GainOverGear value={build.value} base={baseValue} />
                  )
                )}
                {change && <p>{change}</p>}
              </div>
            </div>
            {(tie || idleSet) && (
              <div className="flex flex-wrap items-center gap-x-4 text-sm">
                {tie && <p>{t('tiedBuilds', { count: tie.count })}</p>}
                {idleSet && (
                  <Button
                    variant="link"
                    className="h-11 px-0! underline decoration-input hover:decoration-current md:h-9"
                    onClick={() => openSetting('setConditionals')}
                  >
                    <TriangleAlertIcon aria-hidden />
                    {t('idleSet')}
                  </Button>
                )}
              </div>
            )}
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 @3xl/builds:w-72 @3xl/builds:justify-end @5xl/builds:w-auto">
            <ResultActions {...props} result={result} main>
              <Button
                variant="outline"
                aria-label={t('results.compareBuild', { name })}
                aria-expanded={expanded}
                aria-controls={expanded ? detailsId : undefined}
                onClick={() => setExpanded(!expanded)}
                className="h-11 grow border-primary bg-transparent! text-primary hover:bg-accent! @3xl/builds:h-10 @3xl/builds:grow-0"
              >
                {t('results.compare')}
                <ChevronDownIcon
                  className={cn(
                    'transition-transform',
                    expanded && 'rotate-180'
                  )}
                />
              </Button>
            </ResultActions>
          </div>
        </div>
        <GearArt {...pieces} plan={plan} />
        <div className="flex flex-col gap-1">
          <BuildStats dim={dim} />
          {list.secondStat && build.secondValue !== undefined && (
            <SecondStatValue stat={list.secondStat} value={build.secondValue} />
          )}
          <div className="text-muted-foreground text-sm">
            <GearNames {...pieces} slots={!!tie} />
            {other && <ChangedVsPinned build={build} pinned={other} />}
          </div>
        </div>
        <Hits {...props} />
      </fieldset>
      {expanded && (
        <div
          ref={revealComparison}
          className={cn(
            searchFeedbackClass,
            'mt-5 border-t pt-3 max-lg:scroll-mt-[40dvh]'
          )}
        >
          <BuildDetails
            id={detailsId}
            build={build}
            title={title}
            name={name}
            pinned={props.pinned}
          />
        </div>
      )}
    </div>
  )
  return (
    <Suspense fallback={null}>
      <BuildRow
        build={build}
        dim={dim}
        collapsed={!expanded}
        pinned={props.pinned}
      >
        {content}
      </BuildRow>
    </Suspense>
  )
})

/** How much better a build is than what the Agent wears. */
function GainOverGear({ value, base }: { value: number; base: number }) {
  const { t } = useTranslation('page_optimize')
  const gain = changeText(value, base)
  return (
    <>
      {base !== 0 && (
        <p
          className={cn(
            'font-semibold text-lg leading-tight',
            gain && (value > base ? 'text-positive' : 'text-destructive')
          )}
        >
          {gain
            ? t(value > base ? 'results.over' : 'results.under', { gain })
            : t('results.same')}
        </p>
      )}
      <p className="text-muted-foreground">
        {t('results.gearValue', { value: groupedValue(base) })}
      </p>
    </>
  )
}

/** The final stats that matter for its metric. */
function BuildStats({ dim, columns = 0 }: { dim?: string; columns?: number }) {
  const inputs = useContext(DeferredStatsContext)
  return inputs ? (
    <DeferredKeyStats inputs={inputs} dim={dim} cells={!!columns} />
  ) : (
    <KeyStats dim={dim} cells={!!columns} />
  )
}

const gridStyle =
  'grid grid-cols-1 gap-x-6 @3xl/builds:grid-cols-[minmax(0,1fr)_repeat(var(--columns),auto)_1rem]'

/** Looks like a table where there is room for one. Every cell has its name. */
function NextBuilds({
  tiedWithBest,
  valueLabel,
  gainLabel,
  stats,
  children,
}: {
  tiedWithBest: boolean
  valueLabel: string
  gainLabel: string
  stats: (string | undefined)[]
  children: ReactNode
}) {
  const { t } = useTranslation('page_optimize')
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className={gridStyle}
      style={{ '--columns': stats.length + 3 } as CSSProperties}
    >
      <div className="@3xl/builds:col-span-full @3xl/builds:grid @3xl/builds:grid-cols-subgrid items-end pb-2">
        <h3
          id={titleId}
          className="font-semibold @3xl/builds:font-normal @3xl/builds:text-muted-foreground @3xl/builds:text-sm"
        >
          {t(tiedWithBest ? 'results.tiedWithBest' : 'results.next')}
        </h3>
        {[valueLabel, gainLabel, ...stats, t('results.changes')].map(
          (label, i) => (
            <span
              key={i}
              aria-hidden
              className="hidden max-w-32 text-right text-muted-foreground text-sm @3xl/builds:block"
            >
              {label}
            </span>
          )
        )}
      </div>
      {children}
    </section>
  )
}

const NextBuild = memo(function NextBuild(
  props: ResultProps & {
    /** How many stats have their own column. */
    columns: number
  }
) {
  const { build, dim, valueLabel, tie, sameScore, baseValue } = props
  const { best, pinned, previous, list, columns } = props
  const { t } = useTranslation('page_optimize')
  const worn = wornGear(useCharacterContext()!)
  const result = useResult(props)
  const { title, name, pieces, plan, idleSet, other } = result
  const detailsId = useId()
  const [expanded, setExpanded] = useState(false)
  const count = plan?.slots.length
  const firstInTie = tie?.first === props.index
  // Show the whole first build of a tie, then just what differs. A player’s
  // explicit baseline always takes precedence over that automatic comparison.
  const compareTo =
    tie && !firstInTie && !expanded
      ? (other ??
        (!pinned && {
          build: list.builds[tie.first],
          name: t('buildNumberInText', { number: tie.first + 1 }),
        }))
      : undefined
  const vsBest = !pinned && !sameScore && (
    <Comparison
      value={build.value}
      base={best.value}
      label={t('vsBuild', { name: t('buildNumberInText', { number: 1 }) })}
      labelClass={baseValue === undefined ? '@3xl/builds:sr-only' : undefined}
      muted
    />
  )
  // Its own values are for the target of now, so it needs more room.
  const otherIsSaved = !!other && other.value === undefined
  const content = (
    <div
      data-slot="build"
      className="border-t @3xl/builds:col-span-full @3xl/builds:grid @3xl/builds:grid-cols-subgrid"
    >
      {firstInTie && (
        <h4 className="col-span-full pt-3 font-semibold text-sm">
          {t('tiedBuilds', { count: tie.count })}
        </h4>
      )}
      {/* biome-ignore lint/a11y/useSemanticElements: A fieldset cannot be a subgrid. */}
      <div
        role="group"
        aria-label={title}
        className="relative grid grid-cols-[auto_minmax(0,1fr)_1rem] items-center gap-x-4 gap-y-1.5 py-2.5 transition-colors hover:bg-accent/40 @3xl/builds:col-span-full @3xl/builds:grid-cols-subgrid @3xl/builds:gap-x-6"
      >
        <p className="@3xl/builds:text-right">
          <span className="sr-only">
            {title}: {valueLabel}{' '}
          </span>
          <strong className="font-semibold text-foreground">
            {groupedValue(build.value)}
          </strong>
        </p>
        <div className="@3xl/builds:text-right">
          {other
            ? !otherIsSaved && (
                <VsPinned
                  build={build}
                  pinned={other}
                  labelClass="@3xl/builds:sr-only"
                />
              )
            : !pinned &&
              (baseValue !== undefined ? (
                <Comparison
                  value={build.value}
                  base={baseValue}
                  label={t('vsEquipped', {
                    score: groupedValue(baseValue),
                  })}
                  labelClass="sr-only"
                />
              ) : (
                vsBest
              ))}
        </div>
        <ChevronDownIcon
          aria-hidden
          className={cn(
            'col-start-3 row-start-1 size-4 text-muted-foreground transition-transform @3xl/builds:order-last @3xl/builds:col-start-auto @3xl/builds:row-start-auto',
            expanded && 'rotate-180'
          )}
        />
        <div className="col-span-full flex flex-col gap-1 @3xl/builds:order-first @3xl/builds:col-span-1">
          {compareTo ? (
            <>
              <p className="text-sm">
                <strong>{title}</strong>{' '}
                <span className="text-muted-foreground [overflow-wrap:anywhere]">
                  {t('vsBuild', { name: compareTo.name })}
                </span>
              </p>
              <GearCircles
                {...pieces}
                changes={{ build, base: compareTo.build }}
              />
            </>
          ) : (
            <>
              <GearCircles {...pieces} />
              <div className="flex flex-wrap gap-x-5 text-muted-foreground text-sm">
                <MainStats {...pieces} />
                {idleSet && <p>{t('idleSet')}</p>}
              </div>
            </>
          )}
        </div>
        {!!columns && (
          <div
            className={cn(
              'col-span-full @3xl/builds:contents',
              compareTo && '@max-3xl/builds:hidden'
            )}
          >
            <BuildStats dim={dim} columns={columns} />
          </div>
        )}
        <p className="col-span-full @3xl/builds:col-span-1 @3xl/builds:text-right">
          {count === 0
            ? t('equipped')
            : count !== undefined && (
                <>
                  <span aria-hidden className="hidden @3xl/builds:inline">
                    {count}
                  </span>
                  <span className="@3xl/builds:sr-only">
                    {t('results.pieces', { count })}
                  </span>
                </>
              )}
        </p>
        <div className="col-span-full flex flex-wrap gap-x-4 text-muted-foreground text-sm empty:hidden @3xl/builds:order-last">
          {!columns && !compareTo && <BuildStats dim={dim} />}
          {list.secondStat && build.secondValue !== undefined && (
            <SecondStatValue stat={list.secondStat} value={build.secondValue} />
          )}
          {otherIsSaved && (
            <VsPinned build={build} pinned={other} previous={previous} />
          )}
          {other && !compareTo && (
            <ChangedVsPinned build={build} pinned={other} />
          )}
          <TakenGear plan={plan} />
          {tie && (
            <>
              <p className="sr-only">{t('displayedTie')}</p>
              {!compareTo && <GearNames {...pieces} slots />}
            </>
          )}
          {!plan && !expanded && <p role="alert">{t('equipConflict')}</p>}
        </div>
        <button
          type="button"
          aria-label={t(expanded ? 'collapseBuild' : 'expandBuild', {
            name,
          })}
          aria-expanded={expanded}
          aria-controls={expanded ? detailsId : undefined}
          onClick={() => setExpanded(!expanded)}
          className="absolute inset-0 rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
      </div>
      {expanded && (
        <div className="@3xl/builds:col-span-full">
          <BuildDetails
            id={detailsId}
            build={build}
            title={title}
            name={name}
            pinned={pinned}
          >
            <div className="flex flex-wrap items-center gap-2">
              <ResultActions {...props} result={result} />
              {/* Wearing build 1 makes this the same comparison */}
              {baseValue !== undefined && !isSameGear(best, worn) && vsBest}
            </div>
            <Hits {...props} />
          </BuildDetails>
        </div>
      )}
    </div>
  )
  return (
    <Suspense fallback={null}>
      <BuildRow build={build} dim={dim} collapsed={!expanded} pinned={pinned}>
        {content}
      </BuildRow>
    </Suspense>
  )
})
