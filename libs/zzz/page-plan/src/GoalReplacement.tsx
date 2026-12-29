import {
  type ICachedDisc,
  type ICachedWengine,
  isDisc,
  type OptimizationGoal,
} from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDatabaseContext,
  useDiscLocations,
} from '@zenless-companion/zzz/db-ui'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { DiscComparison, substatName } from './DiscComparison'
import { FarmingLink } from './FarmingLink'
import { analysisAction } from './goalAnalysis'
import type { ReplacementExample } from './replacement'
import { useGoalMetric } from './useGoalMetric'
import { useReplacement } from './useReplacement'

type Props = { goal: OptimizationGoal }

export function GoalReplacement({ goal }: Props) {
  const { t } = useTranslation('page_plan')
  const { database } = useDatabaseContext()
  const { amount } = useGoalMetric(goal.team)
  const [params] = useSearchParams()
  const { state, search, cancel } = useReplacement(goal)
  if (!state) return null
  const result = state.result
  const action = analysisAction[state.status]
  const examples = result?.examples.filter((ex) => ex.gap === 0) ?? []
  const slot = params.get('goal') === goal.agent && params.get('slot')
  const first = examples.find((ex) => ex.disc.slotKey === slot) ?? examples[0]
  const rest = examples.filter((ex) => ex !== first)
  const planned = result?.plannedBuild
  return (
    <div className="space-y-2 text-sm tabular-nums">
      <div className="flex flex-wrap items-center gap-2">
        <strong role="status">
          {state.status === 'done'
            ? state.result.reason === 'examples'
              ? t(first ? 'replacement.success' : 'replacement.unreachable')
              : t(`replacement.${state.result.reason}`)
            : state.status === 'pending' || state.status === 'running'
              ? t('replacement.checking')
              : t(`ownedGear.${state.status}`)}
        </strong>
        <Button
          variant={state.status === 'done' ? 'ghost' : 'outline'}
          className="max-md:h-11"
          onClick={action === 'cancel' ? cancel : search}
        >
          {t(`discBuilds.${action}`)}
        </Button>
      </div>
      {result && (
        <>
          {result.projected && <p>{t('replacement.projected')}</p>}
          {planned && result.reason === 'planned' && (
            <Pieces
              discs={Object.values(planned.discIds).map(
                (id) => database.discs.get(id)!
              )}
              wengine={database.wengines.get(planned.wengineId)!}
            />
          )}
          {first && (
            <>
              <p>
                {t('replacement.baseline', { value: amount(result.baseline) })}
              </p>
              <Profile goal={goal} example={first} />
              {!!rest.length && (
                <details>
                  <summary className="w-fit cursor-pointer py-3 text-primary md:py-1">
                    {t('replacement.more')}
                  </summary>
                  {rest.map((example) => (
                    <Profile
                      key={example.disc.slotKey}
                      goal={goal}
                      example={example}
                    />
                  ))}
                </details>
              )}
            </>
          )}
          {first && (
            <p>
              {first.peak > examples[0].peak
                ? t('replacement.alternative', {
                    peak: first.peak,
                    lowest: examples[0].peak,
                  })
                : t('replacement.cap', { peak: first.peak })}
            </p>
          )}
        </>
      )}
    </div>
  )
}

function Profile({
  goal,
  example,
}: {
  goal: OptimizationGoal
  example: ReplacementExample
}) {
  const { t, i18n } = useTranslation(['page_plan', 'discNames_gen'])
  const { amount } = useGoalMetric(goal.team)
  const { disc, companions, wengine, value } = example
  const { slotKey: slot } = disc
  const set = t(`discNames_gen:${disc.setKey}`)
  const discLocations = useDiscLocations()
  const { version, locations, issue } = discLocations(disc.setKey)
  const character = useCharacterContext()!
  const { database } = useDatabaseContext()
  const old = character.equippedDiscs[slot]
  return (
    <section
      aria-label={t('replacement.label', { slot })}
      className="@container my-2 space-y-1 border-t pt-3"
    >
      <div className="grid items-start gap-x-6 gap-y-3 @5xl:grid-cols-[minmax(0,1fr)_minmax(19rem,31%)]">
        <DiscComparison
          kind="example"
          disc={disc}
          equipped={old ? database.discs.get(old) : undefined}
        />
        <div className="space-y-1">
          <p className="font-semibold text-positive">
            {t('replacement.meets', { value: amount(value) })}
          </p>
          {locations.map(({ id }) => (
            <p key={id}>
              {t('discLocations.verified', {
                stage: t(`discLocations.stages.${id}`),
                set,
                version,
              })}{' '}
              <FarmingLink agent={goal.agent} disc={disc} stage={id} />
            </p>
          ))}
          {issue && <p>{t(`discLocations.${issue}`, { set, version })}</p>}
          {!locations.length && <FarmingLink agent={goal.agent} disc={disc} />}
        </div>
      </div>
      <Pieces discs={companions} wengine={wengine}>
        {!!example.useful.length && (
          <p>
            {t('replacement.useful', {
              stats: getListFormat(i18n.language).format(
                example.useful.map(substatName)
              ),
            })}
          </p>
        )}
      </Pieces>
    </section>
  )
}

function Pieces({
  discs,
  wengine,
  children,
}: {
  children?: React.ReactNode
  discs: ICachedDisc[]
  wengine: ICachedWengine
}) {
  const character = useCharacterContext()!
  const { database } = useDatabaseContext()
  const { t } = useTranslation([
    'page_plan',
    'charNames_gen',
    'discNames_gen',
    'wengineNames_gen',
  ])
  return (
    <details>
      <summary className="w-fit cursor-pointer py-3 text-primary md:py-1">
        {t('replacement.build')}
      </summary>
      {children}
      <ul className="space-y-1">
        {[wengine, ...discs].map((piece) => {
          const old = isDisc(piece)
            ? character.equippedDiscs[piece.slotKey]
            : character.equippedWengine
          if (isDisc(piece) && old !== piece.id)
            return (
              <li key={piece.id} className="border-t py-2">
                <DiscComparison
                  kind="swap"
                  disc={piece}
                  equipped={old ? database.discs.get(old) : undefined}
                />
              </li>
            )
          const title = isDisc(piece)
            ? t('discBuilds.slot', {
                slot: piece.slotKey,
                name: t(`discNames_gen:${piece.setKey}`),
              })
            : t('discBuilds.engine', {
                name: t(`wengineNames_gen:${piece.key}`),
              })
          return (
            <li
              key={piece.id}
              className={
                old === piece.id ? 'text-muted-foreground' : 'font-medium'
              }
            >
              {[
                title,
                !isDisc(piece) && piece.id,
                old === piece.id
                  ? t('replacement.keep')
                  : piece.location
                    ? t('discBuilds.wearer', {
                        agent: t(`charNames_gen:${piece.location}`),
                      })
                    : t('discBuilds.free'),
                old && old !== piece.id && t('discBuilds.replace', { id: old }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </li>
          )
        })}
      </ul>
    </details>
  )
}
