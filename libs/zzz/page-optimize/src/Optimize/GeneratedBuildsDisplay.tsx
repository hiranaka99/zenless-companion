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
  useDiscs,
} from '@zenless-companion/zzz/db-ui'
import {
  largestHit,
  targetMetricKey,
  useEquippedOptTargetValue,
} from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { cn } from 'cn'
import {
  ArrowLeftRightIcon,
  BookmarkPlusIcon,
  ChevronDownIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import {
  type ComponentProps,
  type CSSProperties,
  memo,
  type ReactNode,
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
  BuildSets,
  ChangedVsPinned,
  GearArt,
  GearNames,
  useBuildPieces,
} from './BuildGear'
import { BuildCalculation, BuildRow, DeferredStatsContext } from './BuildRow'
import {
  Comparison,
  changeText,
  DeferredKeyStats,
  KeyStats,
  keyStatsOf,
  LoadingStats,
  type PinnedBuild,
} from './BuildSummary'
import { CurrentScore } from './CurrentScore'
import { EquipBuild, useChangeTexts } from './EquipBuild'
import type { PreviousSearch } from './EquipReview'
import { shortStat } from './format'
import { ResultHits, useCurrentHits } from './HitShares'
import { IconButton } from './IconButton'
import { type Pin, PinButton } from './PinButton'
import { SaveBuild } from './SaveBuild'
import {
  SecondStatValue,
  secondStatText,
  useSecondStatLabel,
} from './SecondStat'
import { resultName, savedTime, targetBuildName } from './savedBuildName'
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
  const equipped = useEquippedOptTargetValue()
  const equippedValue = Number.isFinite(equipped) ? equipped : undefined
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
  const secondLabel = useSecondStatLabel()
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
  const baseValue = current ? equippedValue : undefined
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
    if (matches.length < 2) return
    // Name the other builds on the first row, then refer back to that row.
    const others = i === matches[0] ? matches.slice(1) : [matches[0]]
    const exact = others.every(
      (j) =>
        builds[i].value === builds[j].value &&
        (!secondStat || builds[i].secondValue === builds[j].secondValue)
    )
    if (others[0] === 0)
      return t(exact ? 'results.tiedWithBest' : 'results.roundedTieWithBest')
    return t(exact ? 'tiedBuilds' : 'roundedTie', {
      count: others.length,
      numbers: others.map((j) => String(j + 1)),
    })
  })
  const baseline = pinned?.name ?? t('results.bestInText')
  // Saved builds have no score from this search. Compare those separately below.
  const comparisonLabel =
    !pinned || pinned.build === builds[0]
      ? t('results.vsBest')
      : pinned.value !== undefined
        ? t('vsBuild', { name: baseline })
        : undefined
  // The stats of this Agent say little about a hit of another one.
  const dims = builds.map((build) =>
    targetAgent ? undefined : scoredDim(generatedBuildList, build)
  )
  // The hit that adds the most can differ, and so do the stats that matter.
  const columns = dims.every((dim) => dim === dims[0])
    ? keyStatsOf(dims[0])
    : []
  const rows = builds.map(
    (build, index): ResultProps => ({
      build,
      index,
      dim: dims[index],
      previous,
      list: generatedBuildList,
      baseValue,
      equippedValue,
      hits: currentHits?.hits ?? hits,
      baseHits: currentHits?.equipped,
      valueLabel,
      tie: ties[index],
      best: builds[0],
      pinned,
      onPin,
    })
  )
  return (
    <div className="@container/builds flex flex-col gap-4">
      {previous && (
        <p role="status" className="text-muted-foreground">
          {t('previousSearch', { search: previous })}
          {!running && ` ${t('updatePrevious')}`}
          {builds.length > 1 && ` ${t('results.liveComparison')}`}
        </p>
      )}
      {partial && <p>{t('partialSearch')}</p>}
      <Results
        key={buildDate}
        rows={rows}
        rounded={rounded}
        baseline={baseline}
        comparisonLabel={comparisonLabel}
        stats={columns.map((stat) => statKeyTextMap[stat])}
        secondLabel={
          secondStat && seconds.some(Boolean)
            ? secondLabel(secondStat)
            : undefined
        }
      />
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
  /** Another build shows the same score and second stat, if there is one. */
  tie?: string
  /** The equipped build's value, while the results still apply to it. */
  baseValue?: number
  /** Today's equipped score, also for recalculating previous results. */
  equippedValue?: number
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
  return {
    ...resultName(t, index),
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
  children,
}: ResultProps & {
  result: Result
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
          <IconButton label={t('saveBuild.result', { name })} onClick={open}>
            <BookmarkPlusIcon />
          </IconButton>
        )}
      />
      {children}
      <EquipBuild
        plan={plan}
        build={build}
        name={name}
        main={!previous && !list.partial}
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
}: Pick<ResultProps, 'build' | 'previous'> & {
  pinned: PinnedBuild
}) {
  const { t } = useTranslation('page_optimize')
  if (pinned.value === undefined)
    // The scores of a search don't compare with a saved build's.
    return (
      <BuildCalculation
        fallback={<Skeleton aria-busy="true" className="h-5 w-36" />}
      >
        <CurrentScore pinned={pinned} show={previous ? 'now' : 'change'} />
      </BuildCalculation>
    )
  return (
    <Comparison
      value={build.value}
      base={pinned.value}
      label={t('vsBuild', { name: pinned.name })}
    />
  )
}

/** Keep focus on Compare while bringing the first changed stats into view. */
function revealComparison(panel: HTMLDivElement | null) {
  if (panel) revealSearchFeedback(panel, false, 160)
}

/** The selected build owns the actions, hit breakdown and stat comparison. */
function SelectedBuild({ result, ...props }: ResultProps & { result: Result }) {
  const {
    build,
    dim,
    valueLabel,
    tie,
    baseValue,
    previous,
    list,
    pinned,
    best,
  } = props
  const { t } = useTranslation('page_optimize')
  const worn = wornGear(useCharacterContext()!)
  const { title, name, pieces, plan, idleSet, other } = result
  const { change } = useChangeTexts(plan)
  const detailsId = useId()
  const [expanded, setExpanded] = useState(false)
  const multi = list.builds.length > 1
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div data-slot="build-score" className="min-w-0 flex-1 basis-72">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 [overflow-wrap:anywhere]">
            <h3 className="font-display text-3xl text-heading">{title}</h3>
            <p>
              {!multi && (
                <span className="sr-only">
                  {title}: {valueLabel}{' '}
                </span>
              )}
              <span className="font-semibold text-lg">
                {groupedValue(build.value)}
              </span>{' '}
              <span aria-hidden={!multi} className="text-muted-foreground">
                {valueLabel}
              </span>
            </p>
            {tie && (
              <span className="text-muted-foreground text-sm">{tie}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm empty:hidden">
            {other ? (
              <VsPinned build={build} pinned={other} previous={previous} />
            ) : (
              !pinned &&
              baseValue !== undefined && (
                <GainOverGear value={build.value} base={baseValue} />
              )
            )}
            {props.index !== 0 &&
              !pinned &&
              best.value !== 0 &&
              !isSameGear(best, worn) && (
                <Comparison
                  value={build.value}
                  base={best.value}
                  label={t('vsBuild', {
                    name: t('results.bestInText'),
                  })}
                  muted
                />
              )}
            {change && (
              <p
                className={cn(
                  plan?.slots.length &&
                    'flex items-center gap-1.5 font-semibold text-primary'
                )}
              >
                {!!plan?.slots.length && (
                  <ArrowLeftRightIcon aria-hidden className="size-4 shrink-0" />
                )}
                {change}
              </p>
            )}
            <TakenGear plan={plan} />
            {idleSet && (
              <Button
                variant="link"
                className="h-11 px-0! underline decoration-input hover:decoration-current md:h-8"
                onClick={() => openSetting('setConditionals')}
              >
                <TriangleAlertIcon aria-hidden />
                {t('idleSet')}
              </Button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ResultActions {...props} result={result}>
            <Button
              variant="outline"
              aria-label={t('results.compareBuild', { name })}
              aria-expanded={expanded}
              aria-controls={expanded ? detailsId : undefined}
              onClick={() => setExpanded(!expanded)}
              className="h-11 grow @3xl/builds:h-10 @3xl/builds:grow-0"
            >
              {t('results.compare')}
              <ChevronDownIcon
                className={cn('transition-transform', expanded && 'rotate-180')}
              />
            </Button>
          </ResultActions>
        </div>
      </div>
      <GearArt {...pieces} plan={plan} detailed />
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <BuildStats dim={dim} />
        {list.secondStat && build.secondValue !== undefined && (
          <SecondStatValue stat={list.secondStat} value={build.secondValue} />
        )}
        <div className="text-muted-foreground">
          <GearNames {...pieces} slots={!!tie} />
          {other && <ChangedVsPinned build={build} pinned={other} />}
        </div>
      </div>
      <BuildCalculation
        fallback={
          props.hits && <Skeleton aria-busy="true" className="h-12 w-full" />
        }
      >
        <Hits {...props} />
      </BuildCalculation>
      {expanded && (
        <div
          ref={revealComparison}
          className={cn(
            searchFeedbackClass,
            'border-t pt-3 max-lg:scroll-mt-[40dvh]'
          )}
        >
          <BuildDetails
            id={detailsId}
            build={build}
            title={title}
            name={name}
            pinned={pinned}
          />
        </div>
      )}
    </div>
  )
}

/** How much better a build is than what the Agent wears. */
function GainOverGear({ value, base }: { value: number; base: number }) {
  const { t } = useTranslation('page_optimize')
  const gain = changeText(value, base)
  return (
    <>
      {base !== 0 && (
        <p
          className={cn(
            'font-semibold',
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
  return (
    <BuildCalculation fallback={<LoadingStats dim={dim} cells={!!columns} />}>
      {inputs ? (
        <DeferredKeyStats inputs={inputs} dim={dim} cells={!!columns} />
      ) : (
        <KeyStats dim={dim} cells={!!columns} />
      )}
    </BuildCalculation>
  )
}

/** Read the row calculator so old scores are never divided by today's equipped score. */
function LiveComparison({ base }: { base: number }) {
  return <ComparisonCell value={useEquippedOptTargetValue()} base={base} />
}

function ComparisonCell({
  value,
  base,
  label,
}: {
  value?: number
  base?: number
  label?: string
}) {
  const { t } = useTranslation('page_optimize')
  if (value === undefined || !Number.isFinite(value) || !base)
    return <span className="text-muted-foreground">—</span>
  return (
    <Comparison
      value={value}
      base={base}
      label={label ?? t('vsEquipped', { score: groupedValue(base) })}
      labelClass="sr-only"
    />
  )
}

const mainSlots = ['4', '5', '6'] as const
const statCell = 'hidden @2xl/builds:block'
const mainCell = 'hidden @4xl/builds:block'
const line =
  'col-span-full grid grid-cols-subgrid items-center text-center text-sm [overflow-wrap:anywhere] @max-md/builds:text-xs'

/** One shared set of columns. Keep the score, comparison and swap count on phones. */
function Results({
  rows,
  rounded,
  baseline,
  comparisonLabel,
  stats,
  secondLabel,
}: {
  rows: ResultProps[]
  rounded: number[]
  baseline: string
  comparisonLabel?: string
  stats: (string | undefined)[]
  secondLabel?: string
}) {
  const { t } = useTranslation('page_optimize')
  const [selected, setSelected] = useState(0)
  const mobile = comparisonLabel ? 4 : 3
  const desktop = mobile + stats.length + Number(!!secondLabel)
  const multi = rows.length > 1
  const reference = useDiscs((rows[0].pinned?.build ?? rows[0].best).discIds)
  const high = Math.max(...rounded)
  const low = Math.min(...rounded)
  return (
    <div
      className="grid min-w-0 grid-cols-[auto_repeat(var(--mobile),minmax(0,1fr))] @md/builds:grid-cols-[auto_auto_repeat(var(--mobile),minmax(0,1fr))] @2xl/builds:grid-cols-[auto_auto_repeat(var(--desktop),minmax(0,1fr))] @4xl/builds:grid-cols-[auto_auto_repeat(var(--wide),minmax(0,1fr))]"
      style={
        {
          '--mobile': mobile,
          '--desktop': desktop,
          '--wide': desktop + mainSlots.length,
        } as CSSProperties
      }
    >
      {multi && (
        <div
          className={cn(
            line,
            'rounded-t-lg bg-accent py-2 font-medium text-muted-foreground'
          )}
        >
          <span className="px-3 text-left">{t('results.build')}</span>
          <span className="hidden @md/builds:block">
            {t('searchSettings.sets')}
          </span>
          {mainSlots.map((slot) => (
            <span key={slot} className={mainCell}>
              {t('searchSettings.slot', { slot })}
            </span>
          ))}
          {stats.map((stat) => (
            <span key={stat} className={statCell}>
              {stat}
            </span>
          ))}
          {secondLabel && <span className={statCell}>{secondLabel}</span>}
          <span>{t('results.changes')}</span>
          {comparisonLabel && <span>{comparisonLabel}</span>}
          <span>{t('results.vsEquipped')}</span>
          <span className="px-1 text-heading">{rows[0].valueLabel}</span>
        </div>
      )}
      {rows.map((props, i) => (
        <ResultRow
          key={i}
          {...props}
          reference={reference}
          columns={stats.length}
          secondLabel={secondLabel}
          showComparison={!!comparisonLabel}
          selected={!multi || selected === i}
          onSelect={() => setSelected(selected === i ? (i === 0 ? -1 : 0) : i)}
          heat={high === low ? 0 : (2 * (rounded[i] - low)) / (high - low) - 1}
        />
      ))}
      {multi && (
        <p className="col-span-full hidden items-center gap-2 py-2 text-muted-foreground text-sm @md/builds:flex">
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-full bg-primary"
          />
          {t('results.differences', { name: baseline })}
        </p>
      )}
    </div>
  )
}

function ResultRow({
  reference,
  selected,
  onSelect,
  columns,
  secondLabel,
  showComparison,
  heat,
  ...props
}: ResultProps & {
  reference: ReturnType<typeof useDiscs>
  selected: boolean
  onSelect: () => void
  columns: number
  secondLabel?: string
  showComparison: boolean
  heat: number
}) {
  const { t } = useTranslation('page_optimize')
  const {
    build,
    dim,
    best,
    pinned,
    valueLabel,
    equippedValue,
    list,
    previous,
    tie,
  } = props
  const result = useResult(props)
  const { title, name, pieces, plan, other } = result
  const multi = list.builds.length > 1
  const detailsId = useId()
  const count = plan?.slots.length
  const baseline = pinned?.build ?? best
  const recalculate = multi && !!previous && !!plan && !!equippedValue
  const content = (
    // biome-ignore lint/a11y/useSemanticElements: A fieldset cannot participate in the parent grid.
    <div role="group" aria-label={title} data-slot="build" className="contents">
      {multi && (
        <div
          className={cn(
            line,
            'relative min-h-11 border-border/60 border-b transition-colors hover:bg-accent/70 focus-within:ring-2 focus-within:ring-inset focus-within:ring-ring',
            selected ? 'bg-primary/15' : 'bg-card/40'
          )}
        >
          <div
            className={cn(
              'flex items-center gap-1 px-2 font-semibold @max-md/builds:max-w-19 @max-md/builds:px-1 @max-md/builds:text-left',
              selected && 'text-primary'
            )}
          >
            <ChevronDownIcon
              aria-hidden
              className={cn(
                'size-4 shrink-0 transition-transform',
                !selected && '-rotate-90'
              )}
            />
            <span>{title}</span>
            {!selected && tie && <span className="sr-only">{tie}</span>}
          </div>
          <BuildSets
            discs={pieces.discs}
            reference={reference}
            buttonId={`${detailsId}-select`}
          />
          {mainSlots.map((slot) => {
            const disc = pieces.discs[slot]
            return (
              <span
                key={slot}
                className={cn(
                  mainCell,
                  disc?.mainStatKey !== reference[slot]?.mainStatKey &&
                    'font-medium text-primary'
                )}
              >
                <span className="sr-only">
                  {t('searchSettings.slot', { slot })}{' '}
                </span>
                {disc ? shortStat(disc.mainStatKey) : '—'}
              </span>
            )
          })}
          {!!columns && <BuildStats dim={dim} columns={columns} />}
          {secondLabel && (
            <div className={statCell}>
              {list.secondStat && build.secondValue !== undefined ? (
                <>
                  <span className="sr-only">{secondLabel} </span>
                  {secondStatText(list.secondStat, build.secondValue)}{' '}
                </>
              ) : (
                '—'
              )}
            </div>
          )}
          <p id={`${detailsId}-swaps`}>
            {count === undefined ? (
              <TriangleAlertIcon
                aria-label={t('equipConflict')}
                className="mx-auto size-4 text-destructive"
              />
            ) : (
              <>
                <span aria-hidden>{count}</span>
                <span className="sr-only">
                  {t('results.pieces', { count })}
                </span>
              </>
            )}
          </p>
          {showComparison && (
            <ComparisonCell
              value={build === baseline ? undefined : build.value}
              base={pinned?.value ?? best.value}
              label={t('vsBuild', {
                name: pinned?.name ?? t('results.bestInText'),
              })}
            />
          )}
          <div data-slot="vs-equipped">
            {recalculate ? (
              <BuildCalculation
                fallback={
                  <Skeleton
                    aria-busy="true"
                    className="mx-auto h-4 w-12 max-w-full"
                  />
                }
              >
                <LiveComparison base={equippedValue} />
              </BuildCalculation>
            ) : (
              <ComparisonCell
                value={plan && !previous ? build.value : undefined}
                base={equippedValue}
              />
            )}
          </div>
          <p
            id={`${detailsId}-score`}
            className="flex items-center justify-center self-stretch px-1 text-base text-heading @max-md/builds:text-xs"
            style={{
              backgroundColor: `color-mix(in srgb, var(--${heat > 0 ? 'positive' : 'destructive'}) ${Math.abs(heat) * 26}%, transparent)`,
            }}
          >
            <span className="sr-only">
              {title}: {valueLabel}{' '}
            </span>
            <strong className="font-semibold">
              {groupedValue(build.value)}
            </strong>
          </p>
          {!columns && dim && keyStatsOf(dim).length > 0 && (
            <div className="col-span-full justify-self-end px-3 text-muted-foreground">
              <BuildStats dim={dim} />
            </div>
          )}
          {other && other.value === undefined && !selected && (
            <div className="col-span-full flex flex-wrap justify-end gap-x-4 px-3 text-muted-foreground">
              <VsPinned build={build} pinned={other} previous={previous} />
              <ChangedVsPinned build={build} pinned={other} />
            </div>
          )}
          <button
            type="button"
            id={`${detailsId}-select`}
            className="absolute inset-0 outline-none"
            aria-label={t(selected ? 'collapseBuild' : 'expandBuild', { name })}
            aria-expanded={selected}
            aria-describedby={`${detailsId}-score ${detailsId}-swaps`}
            aria-controls={selected ? detailsId : undefined}
            onClick={onSelect}
          />
        </div>
      )}
      {selected && (
        <div id={detailsId} className="col-span-full order-last min-w-0 pt-1">
          <SelectedBuild {...props} result={result} />
        </div>
      )}
    </div>
  )
  return (
    <BuildRow
      build={build}
      dim={dim}
      collapsed={!selected && !recalculate}
      pinned={pinned}
    >
      {content}
    </BuildRow>
  )
}
