import { getUnitStr } from '@zenless-companion/common/util'
import { TagContext } from '@zenless-companion/game-opt/formula-ui'
import {
  type CharacterKey,
  discSlotToMainStatKeys,
  isBangbooKey,
  isCharacterKey,
  isDiscSetKey,
  isWengineKey,
  statKeyTextMap,
} from '@zenless-companion/zzz/consts'
import {
  type FormulaRef,
  getMainCharacterKey,
  getSecondStat,
  getTeamEnemy,
  getTeamTarget,
  initialCharacterData,
  isEnemyStunned,
  isStunnedConditional,
  missingTargetHits,
  type OptimizationGoal,
  type StatFilterTag,
  sameData,
  type Team,
  type TeamConditional,
} from '@zenless-companion/zzz/db'
import {
  CharacterContext,
  useCharacter,
  useCharacterContext,
  usePickedEnemy,
} from '@zenless-companion/zzz/db-ui'
import {
  agentTag,
  CharCalcProvider,
  getTagLabel,
  HitStunned,
  OptTargetLabel,
  presetRows,
  readSheetConditional,
  resolveOptTarget,
  SetupOwnerTag,
  TagDisplay,
  TargetHitLabel,
  targetValue,
  useZzzCalcContext,
} from '@zenless-companion/zzz/formula-ui'
import {
  getListFormat,
  getNumberFormat,
} from '@zenless-companion/zzz/i18n/formatters'
import {
  shortStat,
  stunnedText,
  TargetPicker,
} from '@zenless-companion/zzz/page-optimize/target-picker'
import { StatLabel } from '@zenless-companion/zzz/svgicons/stat'
import { formatLabels } from '@zenless-companion/zzz/ui/components'
import type { ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { EquippedObservation } from './GoalHistory'
import { useGoalMetric } from './useGoalMetric'

export type GoalSetup = Omit<OptimizationGoal, 'minimum'>

/** Read the saved squad and subscribe to today's gear without mounting Optimize's editors. */
export function GoalFight({
  setup,
  assumptions,
  compare,
  children,
  onSelect,
}: {
  setup: GoalSetup & { minimum?: number }
  assumptions?: boolean
  /** Lists only the assumptions that differ from this setup */
  compare?: GoalSetup
  children?: ReactNode | ((review?: ReactNode) => ReactNode)
  onSelect?: (ref: FormulaRef) => void
}) {
  const { agent, team, minimum } = setup
  const first = useCharacter(getMainCharacterKey(team))
  const second = useCharacter(team.teammates[1]?.characterKey)
  const third = useCharacter(team.teammates[2]?.characterKey)
  const members = [first, second, third]
  const owned = members.find((member) => member?.key === agent)
  const missing = team.teammates.find((_, i) => !members[i])?.characterKey
  const hit = getTeamTarget(team).hits[0]
  if (missing && !onSelect) {
    const review = (
      <>
        <SavedTargetLabel team={team} />
        <NeedsReview missing={missing} team={team} minimum={minimum} />
        {assumptions && <GoalAssumptions setup={setup} compare={compare} />}
      </>
    )
    return typeof children === 'function' ? children(review) : review
  }
  // Only for listing hits. A placeholder never supplies an equipped score.
  const character = owned ?? initialCharacterData(agent)
  return (
    <CharacterContext.Provider value={character}>
      <TagContext.Provider value={agentTag(agent)}>
        <CharCalcProvider
          character={character}
          team={team}
          wengineId={character.equippedWengine}
          discIds={character.equippedDiscs}
        >
          {onSelect ? (
            <>
              {missing && <NeedsReview missing={missing} team={team} />}
              <TargetPicker
                readOnlySetup
                showValues={!missing}
                currentRef={hit?.ref}
                listClassName="min-h-0 flex-1"
                onSelect={onSelect}
              />
            </>
          ) : typeof children === 'function' ? (
            children()
          ) : (
            children
          )}
          {assumptions && <GoalAssumptions setup={setup} compare={compare} />}
        </CharCalcProvider>
      </TagContext.Provider>
    </CharacterContext.Provider>
  )
}

/** The frozen selection, without requiring the roster or a running calculator. */
export function SavedTargetLabel({ team }: { team: Team }) {
  const { t } = useTranslation('page_optimize')
  const { name, hits } = getTeamTarget(team)
  if (missingTargetHits(team)) return name && <strong>{name}</strong>
  if (hits.length === 1) return <TargetHitLabel hit={hits[0]} inline />
  return (
    <>
      {name && <strong>{name}</strong>}
      <ul>
        {hits.map((hit, i) => (
          <li key={i} className="flex flex-wrap items-center gap-1.5 text-sm">
            <TargetHitLabel hit={hit} inline />
            <strong>{t('hitCount', { value: hit.count })}</strong>
            <span className="text-muted-foreground">
              <HitStunned hit={hit} />
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}

function NeedsReview({
  missing,
  team,
  minimum,
}: {
  missing?: CharacterKey
  team: Team
  minimum?: number
}) {
  const { t } = useTranslation(['page_plan', 'charNames_gen'])
  const metric = useGoalMetric(team)
  return (
    <p>
      {minimum !== undefined && (
        <>
          <span>
            {t('optimization.target', { value: metric.amount(minimum) })}
          </span>{' '}
          ·{' '}
        </>
      )}
      <strong className="text-heading">{t('optimization.review')}</strong>{' '}
      {missing
        ? t('optimization.missing', { agent: t(`charNames_gen:${missing}`) })
        : t('optimization.unavailable')}
    </p>
  )
}

export function useGoalTarget(team: Team) {
  const calc = useZzzCalcContext()!
  const owner = getMainCharacterKey(team)
  const { hits, settings, name } = getTeamTarget(team)
  const target = resolveOptTarget(
    owner,
    hits,
    isEnemyStunned(settings.conditionals, owner),
    presetRows(owner, calc)
  )
  return { target, calc, name }
}

export function GoalProgress({
  team,
  minimum,
  trackedGoal,
  heading,
  compact,
}: {
  team: Team
  minimum?: number
  trackedGoal?: OptimizationGoal
  heading?: ReactNode
  compact?: boolean
}) {
  const { t } = useTranslation(['page_plan', 'page_optimize', 'charNames_gen'])
  const geared = useCharacterContext()!.key
  const { target, calc, name } = useGoalTarget(team)
  const metric = useGoalMetric(team)
  if (target.recommended || target.hits.length !== team.frames.length)
    return (
      <div>
        {heading}
        <NeedsReview team={team} minimum={minimum} />
      </div>
    )
  const value = target.hits.every((hit) => hit.available)
    ? targetValue(calc, target.agent, target)
    : undefined
  const gap =
    minimum !== undefined && value !== undefined ? minimum - value : undefined
  return (
    <>
      <div className="text-heading [overflow-wrap:anywhere] [&_li]:flex-wrap [&_span]:whitespace-normal!">
        {heading}
        {target.agent !== geared && (
          <p>
            {t('page_optimize:targetAgent.of', {
              agent: t(`charNames_gen:${target.agent}`),
            })}
          </p>
        )}
        {target.several && name && <strong>{name}</strong>}
        {compact && target.several ? (
          !name && t('optimization.total')
        ) : (
          <SetupOwnerTag>
            <OptTargetLabel target={target} inline />
          </SetupOwnerTag>
        )}
      </div>
      {value === undefined || !Number.isFinite(value) ? (
        <div className="col-span-full @4xl/goal:col-span-1">
          <NeedsReview team={team} minimum={minimum} />
        </div>
      ) : (
        <div
          className={
            heading
              ? 'col-span-full flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm tabular-nums @4xl/goal:col-span-1'
              : 'flex flex-wrap items-baseline gap-x-4 gap-y-1 tabular-nums'
          }
        >
          {trackedGoal && (
            <EquippedObservation
              goal={trackedGoal}
              target={target}
              value={value}
            />
          )}
          <strong className="text-heading">
            {t('optimization.equipped', { value: metric.equipped(value) })}
          </strong>
          {minimum !== undefined && gap !== undefined && (
            <>
              <span>
                {t('optimization.target', { value: metric.amount(minimum) })}
              </span>
              {heading && (
                <div
                  aria-hidden
                  className="h-1.5 w-full overflow-hidden rounded-full bg-accent"
                >
                  <div
                    className={
                      gap <= 0 ? 'h-full bg-positive' : 'h-full bg-primary'
                    }
                    style={{
                      width: `${Math.max(0, Math.min(1, value / minimum)) * 100}%`,
                    }}
                  />
                </div>
              )}
              {gap <= 0 ? (
                <strong className="text-positive">
                  {t('optimization.reached')}
                </strong>
              ) : (
                // Without the gap, both amounts would read the same.
                metric.equipped(value) === metric.equipped(minimum) && (
                  <span>
                    {t(
                      gap * metric.scale < 0.01
                        ? 'optimization.tiny'
                        : 'optimization.gap',
                      {
                        value: metric.amount(
                          Math.max(0.01 / metric.scale, gap)
                        ),
                      }
                    )}
                  </span>
                )
              )}
            </>
          )}
        </div>
      )}
    </>
  )
}

const bangbooLevels = ['level', 'activeSkill', 'additionalAbility'] as const
const defaultStunMultiplier = 150

/** What the hit mode line says. */
function hitMode({ team }: GoalSetup) {
  const { hits, settings } = getTeamTarget(team)
  return [
    settings.critMode,
    hits.map(({ stunned }) => stunned),
    isEnemyStunned(settings.conditionals, getMainCharacterKey(team)),
  ]
}

/** The fight and gear filters that a goal keeps, or only what differs from `compare`. */
export function GoalAssumptions({
  setup,
  compare,
}: {
  setup: GoalSetup
  compare?: GoalSetup
}) {
  const { team, filters, agent } = setup
  const { t, i18n } = useTranslation([
    'page_plan',
    'page_optimize',
    'charNames_gen',
    'bangbooNames_gen',
    'discNames_gen',
    'page_wengine',
  ])
  const list = getListFormat(i18n.language)
  const { t: opt } = useTranslation('page_optimize')
  const {
    hits,
    settings: { conditionals, critMode },
  } = getTeamTarget(team)
  const enemy = usePickedEnemy(getTeamEnemy(team))
  const stunned = isEnemyStunned(conditionals, getMainCharacterKey(team))
  const second = getSecondStat(filters)
  const stat = (tag: StatFilterTag) =>
    [
      tag.qt && opt(`statLimits.${tag.qt}`),
      statKeyTextMap[getTagLabel({ q: tag.q, attribute: tag.attribute })] ??
        tag.q,
    ]
      .filter(Boolean)
      .join(' ')
  const boo = team.bangboo
  const differs = (read: (setup: GoalSetup) => unknown) =>
    !compare || !sameData(read(setup), read(compare))
  /** The rows of a list that the other setup doesn't have. */
  const added = <Row,>(read: (setup: GoalSetup) => Row[] | undefined) => {
    const others = compare && read(compare)
    return (read(setup) ?? []).filter(
      (row) => !others?.some((other) => sameData(row, other))
    )
  }
  const both = filters.setFilter4
  const either = filters.setFilter2.filter((key) => !both.includes(key))
  // The 2-piece list usually repeats all of the 4-piece list.
  const covered =
    both.length > 0 && both.every((key) => filters.setFilter2.includes(key))
  const sets = (keys: typeof both) =>
    list.format(keys.map((key) => t(`discNames_gen:${key}`)))
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] gap-4 text-sm not-has-[h4:not(:only-child)]:hidden">
      <div className="space-y-1 has-[>h4:only-child]:hidden">
        <h4 className="font-semibold text-heading">
          {t('optimization.fightSetup')}
        </h4>
        {agent !== getMainCharacterKey(team) &&
          differs(({ team }) => getMainCharacterKey(team)) && (
            <p>
              {t('goalTarget.roles', {
                agent: t(`charNames_gen:${agent}`),
                owner: t(`charNames_gen:${getMainCharacterKey(team)}`),
              })}
            </p>
          )}
        {differs(({ team }) => [
          team.teammates.map(({ characterKey }) => characterKey),
          team.bangboo?.key,
        ]) && (
          <p>
            {team.teammates
              .map(({ characterKey }) => t(`charNames_gen:${characterKey}`))
              .join(' → ')}
            {boo && ` · ${t(`bangbooNames_gen:${boo.key}`)}`}
          </p>
        )}
        {boo &&
          differs(
            ({ team: { bangboo } }) =>
              bangboo && bangbooLevels.map((key) => bangboo[key])
          ) && (
            <p>
              {bangbooLevels
                .map((key) => `${opt(`bangboo.levels.${key}`)} ${boo[key]}`)
                .join(' · ')}
            </p>
          )}
        {differs(hitMode) && (
          <p>
            {t(`page_optimize:hitModes.${critMode}`)} ·{' '}
            {stunnedText(opt, hits, stunned)}
          </p>
        )}
        {added(({ team }) => getTeamTarget(team).settings.conditionals)
          .filter((row) => !isStunnedConditional(row))
          .map((row) => (
            <Effect
              key={`${row.src}:${row.dst}:${row.sheet}:${row.condKey}`}
              row={row}
            />
          ))}
        {boo &&
          added(({ team }) => team.bangboo?.conditionals).map((row) => (
            <Effect
              key={`${row.src}:${row.condKey}`}
              row={{ ...row, sheet: boo.key, dst: null }}
            />
          ))}
        {added(({ team }) => getTeamTarget(team).settings.bonusStats)
          .filter((s) => !s.disabled)
          .map(({ tag, value }, i) => (
            <p key={i}>
              {opt(`statLimits.${tag.qt}`)} <TagDisplay tag={tag} /> {value}
              {getUnitStr(tag.q)}
            </p>
          ))}
        {added(({ team }) => getTeamTarget(team).settings.enemyStats).map(
          ({ tag, value }, i) => (
            <p key={i}>
              <TagDisplay
                tag={{ ...tag, qt: 'common', et: 'enemy', sheet: 'agg' }}
              />{' '}
              {value}
              {getUnitStr(tag.q)}
            </p>
          )
        )}
        {differs(({ team }) => [
          team.enemyDef,
          team.enemyStunMultiplier,
          team.enemyPreset,
        ]) && (
          <p>
            {enemy && `${enemy.choice.name} · `}
            {t('optimization.enemy', { def: team.enemyDef })}
            {(stunned ||
              hits.some((hit) => hit.stunned) ||
              team.enemyStunMultiplier !== defaultStunMultiplier) &&
              ` · ${t('optimization.enemyStun', { stun: team.enemyStunMultiplier })}`}
          </p>
        )}
      </div>
      <div className="space-y-1 has-[>h4:only-child]:hidden">
        <h4 className="font-semibold text-heading">
          {t('optimization.filters')}
        </h4>
        {differs(({ filters }) => [
          filters.levelLow,
          filters.levelHigh,
          filters.useEquipped,
        ]) && (
          <p>
            {filters.levelLow === filters.levelHigh
              ? t('optimization.fixedLevel', { level: filters.levelLow })
              : t('optimization.rules', {
                  low: filters.levelLow,
                  high: filters.levelHigh,
                })}{' '}
            ·{' '}
            {t(
              filters.useEquipped ? 'optimization.borrow' : 'optimization.own'
            )}
          </p>
        )}
        {differs(({ filters }) => [
          filters.allowRainbow,
          filters.setFilter4,
          filters.setFilter2,
        ]) && (
          <p>
            {opt(
              filters.allowRainbow
                ? 'searchSettings.rainbow'
                : 'restrictions.layout'
            )}
            {both.length > 0 &&
              ` · ${t(covered && !either.length ? 'optimization.setsBoth' : 'optimization.sets4', { sets: sets(both) })}`}
            {covered
              ? either.length > 0 &&
                ` · ${t('optimization.setsAlso', { sets: sets(either) })}`
              : filters.setFilter2.length > 0 &&
                ` · ${t('optimization.sets2', { sets: sets(filters.setFilter2) })}`}
          </p>
        )}
        {(['4', '5', '6'] as const).map((slot) => {
          const allowed = filters[`slot${slot}`]
          const all = allowed.length === discSlotToMainStatKeys[slot].length
          if (compare ? !differs(({ filters }) => filters[`slot${slot}`]) : all)
            return null
          return (
            <p key={slot}>
              <Trans
                t={opt}
                i18nKey="restrictions.slot"
                values={{ slot }}
                components={{
                  stats: (
                    <>
                      {all
                        ? opt('allMainStats')
                        : allowed.length
                          ? formatLabels(
                              list,
                              allowed.map((key) => (
                                <StatLabel key={key} statKey={key}>
                                  {shortStat(key)}
                                </StatLabel>
                              ))
                            )
                          : opt('searchSettings.none')}
                    </>
                  ),
                }}
              />
            </p>
          )
        })}
        {added(({ filters }) => filters.statFilters)
          .filter((s) => !s.disabled)
          .map(({ tag, isMax, value }, i) => (
            <p key={i}>
              <StatLabel statKey={tag.attribute ?? tag.q}>
                {opt(
                  isMax ? 'searchSettings.atMost' : 'searchSettings.atLeast',
                  {
                    stat: stat(tag),
                    value: `${value}${getUnitStr(tag.q)}`,
                  }
                )}
              </StatLabel>
            </p>
          ))}
        {agent !== getMainCharacterKey(team) &&
          differs(({ filters }) => getSecondStat(filters)) && (
            <p>
              {opt('secondStat.title')} ·{' '}
              {second ? (
                <StatLabel statKey={second.attribute ?? second.q}>
                  {stat(second)}
                </StatLabel>
              ) : (
                opt('secondStat.none')
              )}
            </p>
          )}
        {differs(({ filters }) => [
          filters.optWengine,
          filters.optWengine && [
            filters.wlevelLow,
            filters.wlevelHigh,
            filters.wEngineTypes,
            filters.useEquippedWengine,
          ],
        ]) && (
          <p>
            {filters.optWengine
              ? t('optimization.engine', {
                  low: filters.wlevelLow,
                  high: filters.wlevelHigh,
                })
              : t('optimization.currentEngine')}
            {filters.optWengine && (
              <>
                {' · '}
                {list.format(
                  filters.wEngineTypes.map((key) =>
                    t(`page_wengine:specialty.${key}`)
                  )
                ) || opt('searchSettings.none')}
                {!filters.useEquippedWengine &&
                  ` · ${opt('restrictions.wengineOwners')}`}
              </>
            )}
          </p>
        )}
      </div>
    </div>
  )
}

function Effect({
  row: { sheet, src, dst, condKey, condValue },
}: {
  row: TeamConditional
}) {
  const { t, i18n } = useTranslation([
    'charNames_gen',
    'discNames_gen',
    'wengineNames_gen',
    'bangbooNames_gen',
    'ui',
  ])
  const calc = useZzzCalcContext()
  const label = readSheetConditional(sheet, condKey)?.label
  const source = isWengineKey(sheet)
    ? t(`wengineNames_gen:${sheet}`)
    : isDiscSetKey(sheet)
      ? t(`discNames_gen:${sheet}`)
      : isBangbooKey(sheet)
        ? t(`bangbooNames_gen:${sheet}`)
        : isCharacterKey(sheet)
          ? t(`charNames_gen:${sheet}`)
          : t('ui:statSources.enemySettings')
  return (
    <div>
      {t(`charNames_gen:${src}`)}
      {dst && ` → ${t(`charNames_gen:${dst}`)}`}
      {src !== sheet && ` · ${source}`} ·{' '}
      {typeof label === 'function'
        ? calc
          ? label(calc.withTag({ src }), condValue)
          : condKey
        : (label ?? condKey)}{' '}
      · {getNumberFormat(i18n.language).format(condValue)}
    </div>
  )
}
