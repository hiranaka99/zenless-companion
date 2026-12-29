import {
  type DiscSubStatKey,
  statKeyTextMap,
} from '@zenless-companion/zzz/consts'
import {
  type ICachedDisc,
  type ICachedWengine,
  isDisc,
  type OptimizationGoal,
} from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import { shortStat } from '@zenless-companion/zzz/page-optimize/target-picker'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { useDiscLocations } from './discLocations'
import { analysisAction } from './goalAnalysis'
import type { ReplacementExample } from './replacement'
import { useGoalMetric } from './useGoalMetric'
import { useReplacement } from './useReplacement'

type Props = { goal: OptimizationGoal }

export function GoalReplacement({ goal }: Props) {
  const { t } = useTranslation('page_plan')
  const [params] = useSearchParams()
  const linked =
    params.get('goal') === goal.agent && params.get('gear') === 'replacement'
  const [open, setOpen] = useState(linked)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (linked) {
      setOpen(true)
      if (!params.has('step')) button.current?.focus()
    }
  }, [linked, params])
  return (
    <div>
      <Button
        ref={button}
        variant="link"
        className="px-0 max-md:h-11"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {t(open ? 'replacement.close' : 'replacement.open')}
      </Button>
      {open && <Comparison goal={goal} />}
    </div>
  )
}

function Comparison({ goal }: Props) {
  const { t } = useTranslation('page_plan')
  const { database } = useDatabaseContext()
  const { amount } = useGoalMetric(goal.team)
  const [params] = useSearchParams()
  const { state, search, cancel } = useReplacement(goal)
  if (!state) return null
  const result = state.result
  const action = analysisAction[state.status]
  const examples = result?.examples ?? []
  const slot = params.get('goal') === goal.agent && params.get('slot')
  const first =
    examples.find((ex) => !ex.gap && ex.disc.slotKey === slot) ?? examples[0]
  const rest = examples.filter((ex) => ex !== first)
  const planned = result?.plannedBuild
  return (
    <div className="space-y-2 text-sm tabular-nums">
      <div className="flex flex-wrap items-center gap-2">
        <strong role="status">
          {state.status === 'done'
            ? state.result.reason === 'examples'
              ? first.gap
                ? t('replacement.closest')
                : first.peak > examples[0].peak
                  ? t('replacement.alternative', {
                      peak: first.peak,
                      lowest: examples[0].peak,
                    })
                  : t('replacement.success', { peak: first.peak })
              : t(`replacement.${state.result.reason}`)
            : state.status === 'pending' || state.status === 'running'
              ? t('replacement.checking')
              : t(`ownedGear.${state.status}`)}
        </strong>
        <Button
          variant="outline"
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
          {(first ||
            result.reason === 'none' ||
            result.reason === 'limits') && (
            <p className="text-muted-foreground">
              {t('replacement.scope', { profiles: result.profiles })}
            </p>
          )}
        </>
      )}
    </div>
  )
}

const substatName = (key: DiscSubStatKey) =>
  key === 'pen' ? (statKeyTextMap[key] ?? key) : shortStat(key)

function Profile({
  goal,
  example,
}: {
  goal: OptimizationGoal
  example: ReplacementExample
}) {
  const { t, i18n } = useTranslation(['page_plan', 'discNames_gen'])
  const { amount } = useGoalMetric(goal.team)
  const { disc, companions, wengine, value, gap } = example
  const { slotKey: slot } = disc
  const set = t(`discNames_gen:${disc.setKey}`)
  const discLocations = useDiscLocations()
  const { version, locations, issue } = discLocations(disc.setKey)
  const character = useCharacterContext()!
  const old = character.equippedDiscs[slot]
  return (
    <section
      aria-label={t('replacement.label', { slot })}
      className="space-y-1 border-l-2 border-primary pl-3 my-2"
    >
      <h4 className="font-semibold text-heading">
        {t('replacement.profile', {
          slot,
          set,
          stat: shortStat(disc.mainStatKey),
          level: disc.level,
          rank: disc.rarity,
        })}
      </h4>
      {!!example.useful.length && (
        <p>
          {t('replacement.useful', {
            stats: getListFormat(i18n.language).format(
              example.useful.map(substatName)
            ),
          })}
        </p>
      )}
      <ul className="flex flex-wrap gap-x-4">
        {disc.substats.map(({ key, upgrades }) => (
          <li key={key}>
            {t('replacement.rolls', {
              stat: key && substatName(key),
              rolls: upgrades,
            })}
          </li>
        ))}
      </ul>
      {locations.map(({ id }) => (
        <p key={id}>
          {t('discLocations.verified', {
            stage: t(`discLocations.stages.${id}`),
            set,
            version,
          })}
        </p>
      ))}
      {issue && <p>{t(`discLocations.${issue}`, { set, version })}</p>}
      <p className="font-semibold">
        {t(gap ? 'replacement.short' : 'replacement.meets', {
          value: amount(value),
          gap: amount(gap),
        })}
      </p>
      {old && <p>{t('discBuilds.replace', { id: old })}</p>}
      <Pieces discs={companions} wengine={wengine} />
    </section>
  )
}

function Pieces({
  discs,
  wengine,
}: {
  discs: ICachedDisc[]
  wengine: ICachedWengine
}) {
  const character = useCharacterContext()!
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
      <ul className="space-y-1">
        {[wengine, ...discs].map((piece) => {
          const old = isDisc(piece)
            ? character.equippedDiscs[piece.slotKey]
            : character.equippedWengine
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
                piece.id,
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
