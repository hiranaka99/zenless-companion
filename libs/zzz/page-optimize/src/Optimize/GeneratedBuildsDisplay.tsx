import {
  groupedValue,
  shallowCompareObj,
  valueString,
} from '@zenless-companion/common/util'
import { statKeyTextMap } from '@zenless-companion/zzz/consts'
import {
  activeConditionals,
  type GeneratedBuild,
  type GeneratedBuildList,
  isStunnedConditional,
  planBuildEquip,
  sameHits,
  type TeamConditional,
} from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDatabaseContext,
  useDiscs,
  useInventoryLocked,
  useTargetSetting,
  useTeamSlice,
} from '@zenless-companion/zzz/db-ui'
import {
  largestHit,
  squadChangesLabel,
  targetMetricKey,
  useEquippedOptTargetValue,
  useResolvedOptTarget,
  useSetupOwner,
} from '@zenless-companion/zzz/formula-ui'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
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
import { CurrentMetric, CurrentScore } from './CurrentScore'
import { EquipBuild } from './EquipBuild'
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
import { ResultSetConditionals } from './SetConditionals'
import { resultName, savedTime, targetBuildName } from './savedBuildName'
import { useBangbooEffect } from './useBangbooEffect'

type ListProps = {
  current: boolean
  generatedBuildList: GeneratedBuildList
  pinned?: PinnedBuild
  /** Missing if there is no other build to compare. */
  onPin?: (pin: Pin) => void
}

const GeneratedBuildsDisplay = memo(function GeneratedBuildsDisplay({
  current,
  generatedBuildList,
  pinned,
  onPin,
}: ListProps) {
  const { t } = useTranslation('page_optimize')
  const agentMetric = useAgentMetric()
  const { database } = useDatabaseContext()
  const character = useCharacterContext()!
  const equipped = useEquippedOptTargetValue()
  const equippedValue = Number.isFinite(equipped) ? equipped : undefined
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
  const previous = !current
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
  // A rounded tie or a different secondary score is not interchangeable.
  const best = builds[0]
  const swapCounts = builds.map((build) =>
    !previous &&
    build.value === best.value &&
    (!secondStat || build.secondValue === best.secondValue)
      ? planBuildEquip(database, character.key, build)?.slots.length
      : undefined
  )
  const fewest = Math.min(
    ...swapCounts.map((count) => count ?? Number.POSITIVE_INFINITY)
  )
  const highlightFewest =
    Number.isFinite(fewest) &&
    swapCounts.some((count) => count !== undefined && count > fewest)
  const comparisonLabel =
    pinned &&
    (pinned.build === builds[0]
      ? t('results.vsBest')
      : t('vsBuild', { name: pinned.name }))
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
      fewest: highlightFewest && swapCounts[index] === fewest,
      best: builds[0],
      pinned,
      onPin,
    })
  )
  return (
    <div className="@container/builds flex flex-col gap-3">
      {!previous && <ResultContext list={generatedBuildList} />}
      {previous && <PreviousSearch list={generatedBuildList} metric={metric} />}
      {partial && <p>{t('partialSearch')}</p>}
      <Results
        key={buildDate}
        rows={rows}
        rounded={rounded}
        comparisonLabel={comparisonLabel}
        stats={columns}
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

/** The setup column and the phone header can both be out of view. */
function ResultContext({ list }: { list: GeneratedBuildList }) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const { key } = useCharacterContext()!
  const target = targetBuildName(
    t,
    list,
    list.targetAgent && t(`charNames_gen:${list.targetAgent}`)
  )
  return (
    <p className="text-muted-foreground text-sm [overflow-wrap:anywhere]">
      {[
        t(`charNames_gen:${key}`),
        target,
        list.critMode && t(`hitModes.${list.critMode}`),
      ]
        .filter(Boolean)
        .join(' · ')}
    </p>
  )
}

/** When a search was, and what changed since of what it was for. */
function PreviousSearch({
  list: {
    target,
    targetLabel,
    targetName,
    hits,
    buildDate,
    critMode,
    conditionals,
    bangboo,
    targetAgent,
  },
  metric,
}: {
  list: GeneratedBuildList
  metric: string
}) {
  const { t } = useTranslation([
    'page_optimize',
    'charNames_gen',
    'bangbooNames_gen',
  ])
  const running = useSearchState((state) => state.status === 'running')
  const { key } = useCharacterContext()!
  const owner = useSetupOwner()!
  const { list: hitsNow, hits: resolvedHits } = useResolvedOptTarget()
  const critModeNow = useTargetSetting(owner, 'critMode')
  const conditionalsNow = useTeamSlice(owner, activeConditionals)
  const bangbooNow = useBangbooEffect()
  const agent = targetAgent ?? key

  const parts: string[] = []
  if (agent !== owner) parts.push(t(`charNames_gen:${agent}`))
  const searched = hits ?? (target ? [{ ref: target, count: 1 }] : [])
  if (
    agent !== owner ||
    !searched.length ||
    !sameHits(searched, hitsNow) ||
    resolvedHits.some(({ tag }) => tag && squadChangesLabel(tag))
  )
    parts.push(targetName ?? targetLabel ?? t('unknownTarget'), metric)
  // Older lists don't say what they assumed.
  if (critMode && critMode !== critModeNow)
    parts.push(t('hitMode', { mode: t(`hitModes.${critMode}`) }))
  if (conditionals) {
    const before = countConditionals(key, conditionals)
    const now = countConditionals(key, conditionalsNow)
    const stunned = stunnedText(t, hits ?? [{}], before.stunned)
    if (stunned !== stunnedText(t, hitsNow, now.stunned)) parts.push(stunned)
    if (!sameEffects(conditionals, conditionalsNow))
      parts.push(
        t('conditionalsOn', {
          count: before.setup + before.wengine + before.disc,
        })
      )
  }
  if (bangboo && !shallowCompareObj(bangboo, bangbooNow ?? {}))
    parts.push(bangbooText(t, bangboo))
  parts.push(savedTime(t, buildDate))
  return (
    <p role="status" className="text-muted-foreground">
      {t('previousSearch', { search: parts.join(' · ') })}
      {!running && ` ${t('updatePrevious')}`}
    </p>
  )
}

/** Whether the same effects were on. The enemy's Stunned state is none. */
function sameEffects(
  a: readonly TeamConditional[],
  b: readonly TeamConditional[]
) {
  const [before, now] = [a, b].map((list) =>
    list.filter((conditional) => !isStunnedConditional(conditional))
  )
  return (
    before.length === now.length &&
    before.every((one) => now.some((other) => shallowCompareObj(one, other)))
  )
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
  fewest: boolean
  /** The equipped build's value, while the results still apply to it. */
  baseValue?: number
  /** Today's equipped score, also for recalculating previous results. */
  equippedValue?: number
  best: GeneratedBuild
  pinned?: PinnedBuild
  /** The inputs of the search changed since. */
  previous: boolean
  list: GeneratedBuildList
  /** Those of the search, if it was for several. */
  hits: ComponentProps<typeof ResultHits>['hits']
  /** What they add to the equipped gear, while the results still apply to it. */
  baseHits: number[] | undefined
  onPin?: (pin: Pin) => void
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
}: ResultProps & { result: Result }) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const { targetAgent } = list
  const locked = useInventoryLocked()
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
      <EquipBuild
        plan={plan}
        build={build}
        name={name}
        main={
          !previous &&
          !list.partial &&
          (baseValue === undefined || build.value > baseValue)
        }
        // The gear above already shows the swaps. Older results have to be
        // searched again, and Live Import equips nothing here.
        noSwaps={locked || previous}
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

/** The selected build owns the actions, hit breakdown and stat comparison. */
function SelectedBuild(props: ResultProps) {
  const result = useResult(props)
  const { build, dim, valueLabel, tie, baseValue, previous, list, pinned } =
    props
  const { title, name, pieces, plan, idleSet, other } = result
  const multi = list.builds.length > 1
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div
          data-result-start={multi ? undefined : ''}
          data-slot="build-score"
          className="min-w-0 flex-1 basis-72"
        >
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 [overflow-wrap:anywhere]">
            {/* A single result is right below the heading of the results. */}
            <h3
              className={cn(
                'font-display text-3xl text-heading',
                !multi && 'sr-only'
              )}
            >
              {title}
            </h3>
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
            {(multi || pinned) &&
              baseValue !== undefined &&
              plan?.slots.length !== 0 &&
              build.value <= baseValue && (
                <GainOverGear value={build.value} base={baseValue} />
              )}
            {!multi &&
              (other ? (
                <VsPinned build={build} pinned={other} previous={previous} />
              ) : (
                !pinned &&
                baseValue !== undefined &&
                plan?.slots.length !== 0 && (
                  <GainOverGear value={build.value} base={baseValue} />
                )
              ))}
            {idleSet && <ResultSetConditionals setKey={idleSet} />}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ResultActions {...props} result={result} />
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {!multi && <BuildStats dim={dim} />}
        {list.secondStat && build.secondValue !== undefined && (
          // On wide screens, the row of several results has it.
          <div className={cn(multi && '@2xl/builds:hidden')}>
            <SecondStatValue stat={list.secondStat} value={build.secondValue} />
          </div>
        )}
        <div className="text-muted-foreground">
          <GearNames discs={pieces.discs} slots={!!tie} />
          {other && <ChangedVsPinned build={build} pinned={other} />}
        </div>
      </div>
      <GearArt {...pieces} plan={plan} detailed />
      <BuildCalculation
        fallback={
          props.hits && <Skeleton aria-busy="true" className="h-12 w-full" />
        }
      >
        <Hits {...props} />
      </BuildCalculation>
      {/* Without a plan, a piece is gone and its stats are unknown. */}
      {plan && (
        <div className="border-t pt-3">
          <BuildDetails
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
function LiveComparison(
  props: Omit<ComponentProps<typeof ComparisonCell>, 'value'>
) {
  return (
    <BuildCalculation
      fallback={
        <Skeleton aria-busy="true" className="mx-auto h-4 w-12 max-w-full" />
      }
    >
      <LiveCell {...props} />
    </BuildCalculation>
  )
}

const LiveCell = (props: ComponentProps<typeof LiveComparison>) => (
  <ComparisonCell {...props} value={useEquippedOptTargetValue()} />
)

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
      label={label ?? t('results.vsEquipped')}
      labelClass="sr-only"
    />
  )
}

const mainSlots = ['4', '5', '6'] as const
const statCell = 'hidden @2xl/builds:block'
const mainCell = 'hidden @4xl/builds:block'
const line =
  'col-span-full grid grid-cols-subgrid items-center text-center text-sm [overflow-wrap:anywhere] @max-md/builds:text-[0.8125rem]'

/** One shared set of columns. Keep the score, comparison and swap count on phones. */
function Results({
  rows,
  rounded,
  comparisonLabel,
  stats,
  secondLabel,
}: {
  rows: ResultProps[]
  rounded: number[]
  comparisonLabel?: string
  stats: ReturnType<typeof keyStatsOf>
  secondLabel?: string
}) {
  const { t } = useTranslation('page_optimize')
  const [selected, setSelected] = useState(0)
  // Without the score, which must fit on one line.
  const secondStat = rows[0].list.secondStat
  const comparisonColumns = comparisonLabel ? 3 : 2
  const desktop = comparisonColumns + stats.length + Number(!!secondLabel)
  const detailsId = useId()
  const { previous, pinned } = rows[0]
  const reference = useDiscs((rows[0].pinned?.build ?? rows[0].best).discIds)
  if (rows.length === 1) return <ResultPanel {...rows[0]} />
  const high = Math.max(...rounded)
  const low = Math.min(...rounded)
  return (
    <div
      id="opt-result-list"
      className="grid min-w-0 grid-cols-[auto_auto_minmax(min-content,1fr)_minmax(var(--score),1fr)] @md/builds:grid-cols-[auto_auto_repeat(var(--mobile),minmax(0,1fr))_minmax(var(--score),1fr)] @2xl/builds:grid-cols-[auto_auto_repeat(var(--desktop),minmax(0,1fr))_minmax(var(--score),1fr)] @4xl/builds:grid-cols-[auto_auto_repeat(var(--wide),minmax(0,1fr))_minmax(var(--score),1fr)]"
      style={
        {
          '--mobile': comparisonColumns,
          '--score': `calc(${Math.max(...rows.map(({ build }) => groupedValue(build.value).length))}ch + 0.5rem)`,
          '--desktop': desktop,
          '--wide': desktop + mainSlots.length,
        } as CSSProperties
      }
    >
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
            <StatLabel statKey={stat}>{statKeyTextMap[stat]}</StatLabel>
          </span>
        ))}
        {secondLabel && secondStat && (
          <span className={statCell}>
            <StatLabel statKey={secondStat.attribute ?? secondStat.q}>
              {secondLabel}
            </StatLabel>
          </span>
        )}
        <span className="px-1">{t('results.changes')}</span>
        {comparisonLabel && (
          <span
            title={comparisonLabel}
            className="line-clamp-3 @max-md/builds:hidden"
          >
            {previous &&
              (pinned?.value === undefined
                ? t('results.now')
                : t('results.then'))}{' '}
            {comparisonLabel}
          </span>
        )}
        <span className="px-1 [overflow-wrap:normal]">
          {previous && (
            <>
              {t('results.now')} <CurrentMetric /> <br />
            </>
          )}
          {t('results.vsEquipped')}
        </span>
        <span className="px-1 text-heading">
          {previous && t('results.then')} {rows[0].valueLabel}
        </span>
      </div>
      {rows.map((props, i) => (
        <ResultRow
          key={props.index}
          {...props}
          reference={reference}
          columns={stats.length}
          secondLabel={secondLabel}
          selected={selected === i}
          panelId={detailsId}
          onSelect={() => setSelected(selected === i ? -1 : i)}
          heat={high === low ? 0 : (2 * (rounded[i] - low)) / (high - low) - 1}
        />
      ))}
      {selected >= 0 && (
        <div id={detailsId} className="col-span-full min-w-0 pt-2">
          <ResultPanel key={selected} {...rows[selected]} />
        </div>
      )}
    </div>
  )
}

/** Keep all row controls before the selected details in keyboard order. */
function ResultPanel(props: ResultProps) {
  const { t } = useTranslation('page_optimize')
  const { title } = resultName(t, props.index)
  const single = props.list.builds.length === 1
  return (
    <BuildRow build={props.build} dim={props.dim} pinned={props.pinned}>
      <fieldset
        className="min-w-0"
        aria-label={single ? title : t('results.selected', { title })}
        data-slot="build"
      >
        <SelectedBuild {...props} />
      </fieldset>
    </BuildRow>
  )
}

function ResultRow({
  reference,
  selected,
  panelId,
  onSelect,
  columns,
  secondLabel,
  heat,
  ...props
}: ResultProps & {
  reference: ReturnType<typeof useDiscs>
  selected: boolean
  panelId: string
  onSelect: () => void
  columns: number
  secondLabel?: string
  heat: number
}) {
  const { t } = useTranslation('page_optimize')
  const { build, dim, pinned, valueLabel, equippedValue, list, previous, tie } =
    props
  const result = useResult(props)
  const { title, name, pieces, plan } = result
  const detailsId = useId()
  const count = plan?.slots.length
  const recalculate = !!previous && !!plan && !!equippedValue
  const content = (
    // biome-ignore lint/a11y/useSemanticElements: A fieldset cannot participate in the parent grid.
    <div role="group" aria-label={title} data-slot="build" className="contents">
      <div
        data-result-start={props.index === 0 ? '' : undefined}
        className={cn(
          line,
          'relative min-h-11 transition-colors after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:border-border/60 after:border-b hover:bg-accent/70 focus-within:ring-2 focus-within:ring-inset focus-within:ring-ring',
          selected ? 'bg-primary/15' : 'bg-card/40'
        )}
      >
        <div
          className={cn(
            'flex items-center gap-1 px-2 font-semibold @max-md/builds:max-w-21 @max-md/builds:px-1 @max-md/builds:text-left',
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
          <span>{props.index === 0 ? t('results.shortBest') : title}</span>
          {tie && <span className="sr-only">{tie}</span>}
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
              {disc ? (
                <StatLabel statKey={disc.mainStatKey}>
                  {shortStat(disc.mainStatKey)}
                </StatLabel>
              ) : (
                '—'
              )}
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
        <p className="px-1" id={`${detailsId}-swaps`}>
          {count === undefined ? (
            <TriangleAlertIcon
              aria-label={t('equipConflict')}
              className="mx-auto size-4 text-destructive"
            />
          ) : (
            <>
              <span aria-hidden>{count}</span>
              {props.fewest && (
                <span className="block text-[0.8125rem] text-primary">
                  {t('results.fewestSwaps')}
                </span>
              )}
              <span className="sr-only">{t('results.pieces', { count })}</span>
            </>
          )}
        </p>
        {pinned && (
          <div className="whitespace-nowrap @max-md/builds:col-span-full @max-md/builds:row-start-2 @max-md/builds:flex @max-md/builds:items-center @max-md/builds:justify-end @max-md/builds:gap-2 @max-md/builds:px-2 @max-md/builds:pb-1">
            <span
              aria-hidden
              className="min-w-0 truncate text-muted-foreground @md/builds:hidden"
            >
              {previous &&
                (pinned.value === undefined
                  ? t('results.now')
                  : t('results.then'))}{' '}
              {pinned.build === props.best
                ? t('results.vsBest')
                : t('vsBuild', { name: pinned.name })}
            </span>
            {pinned.value === undefined ? (
              // The scores of a search don't compare with a saved build's.
              <LiveComparison
                base={pinned.currentValue}
                label={t('vsBuild', { name: pinned.name })}
              />
            ) : (
              <ComparisonCell
                value={build === pinned.build ? undefined : build.value}
                base={pinned.value}
                label={t('vsBuild', { name: pinned.name })}
              />
            )}
          </div>
        )}
        <div className="whitespace-nowrap" data-slot="vs-equipped">
          {recalculate ? (
            <LiveComparison base={equippedValue} />
          ) : (
            <ComparisonCell
              value={plan && !previous ? build.value : undefined}
              base={equippedValue}
            />
          )}
        </div>
        <p
          id={`${detailsId}-score`}
          className="flex items-center justify-center self-stretch px-1 text-base text-heading @max-md/builds:text-[0.8125rem]"
          style={{
            backgroundColor: `color-mix(in srgb, var(--${heat > 0 ? 'positive' : 'destructive'}) ${Math.abs(heat) * 26}%, transparent)`,
          }}
        >
          <span className="sr-only">
            {title}: {valueLabel}{' '}
          </span>
          <strong className="whitespace-nowrap font-semibold">
            {groupedValue(build.value)}
          </strong>
        </p>
        {!columns && dim && keyStatsOf(dim).length > 0 && (
          <div className="col-span-full justify-self-end px-3 text-muted-foreground">
            <BuildStats dim={dim} />
          </div>
        )}
        <button
          type="button"
          id={`${detailsId}-select`}
          className="absolute inset-0 outline-none"
          aria-label={t(selected ? 'collapseBuild' : 'expandBuild', { name })}
          aria-expanded={selected}
          aria-describedby={`${detailsId}-score ${detailsId}-swaps`}
          aria-controls={selected ? panelId : undefined}
          onClick={onSelect}
        />
      </div>
    </div>
  )
  return (
    <BuildRow build={build} dim={dim} collapsed={!recalculate} pinned={pinned}>
      {content}
    </BuildRow>
  )
}
