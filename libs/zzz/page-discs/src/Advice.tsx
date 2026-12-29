import { type CharacterKey, discMaxLevel } from '@zenless-companion/zzz/consts'
import type {
  DiscReview,
  ICachedDisc,
  LockStrictness,
} from '@zenless-companion/zzz/db'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import type { DiscAdvice } from '@zenless-companion/zzz/solver/disc-advice'
import { discStatName } from '@zenless-companion/zzz/ui/disc'
import {
  type DiscAdviceSetup,
  useDiscAdvice,
  useDiscComparisons,
  useDiscWatches,
} from '@zenless-companion/zzz/ui/disc-advice'
import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { TryInOptimize } from './DiscPin'
import { GoalWatch } from './GoalWatch'
import { RuleResult } from './RuleDetails'

const Outcome = lazy(() =>
  import('./Outcome.js').then(({ Outcome }) => ({ default: Outcome }))
)

const Combination = lazy(() =>
  import('./Combination.js').then(({ Combination }) => ({
    default: Combination,
  }))
)

const Leveling = lazy(() =>
  import('./Leveling.js').then(({ Leveling }) => ({ default: Leveling }))
)

function AdviceLoading() {
  const { t } = useTranslation('disc')
  return (
    <div role="status" className="space-y-2 py-1">
      <span className="sr-only">{t('advice.working')}</span>
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
    </div>
  )
}

export function Advice({
  disc,
  row,
  preference,
  references,
}: {
  references?: ReadonlyMap<string, string[]>
  disc: ICachedDisc
  row?: DiscReview
  preference?: LockStrictness
}) {
  const { t } = useTranslation(['disc', 'charNames_gen'])
  const advise = useDiscAdvice()
  const { primary, alternatives, checks, verdict, pendingLock } = advise(
    disc,
    preference
  )
  if (!checks.length) return null
  return (
    <div className="space-y-1">
      {primary && verdict ? (
        <>
          <strong className="text-heading">
            {t(
              verdict === 'lock' && !pendingLock
                ? 'advice.confirmed'
                : `advice.${verdict}`
            )}{' '}
            · {t(`charNames_gen:${primary.agent}`)}
          </strong>
          <Reason check={primary} />
          {alternatives.map((check) => (
            <div key={check.agent}>
              <span className="font-medium">
                {t('advice.also', { name: t(`charNames_gen:${check.agent}`) })}
              </span>
              <Reason check={check} />
            </div>
          ))}
        </>
      ) : verdict === 'noMatch' ? (
        <>
          <strong>{t('advice.noMatch')}</strong>
          <p>{t('advice.scope')}</p>
        </>
      ) : (
        <strong>{t('advice.incomplete')}</strong>
      )}
      {checks
        .filter((check) => !check.verdict)
        .map((check) => (
          <div key={check.agent}>
            {t(`charNames_gen:${check.agent}`)}
            <Reason check={check} />
          </div>
        ))}
      {row &&
        references &&
        checks.map(
          ({ agent, comparison }) =>
            (comparison.status === 'done' ||
              comparison.status === 'reserved') && (
              <Suspense key={agent} fallback={<AdviceLoading />}>
                <Combination
                  references={references}
                  row={row}
                  disc={disc}
                  agent={agent}
                  lostSet={comparison.upgrade?.swap.lostSet}
                />
              </Suspense>
            )
        )}
      {row && (
        <div className="flex flex-wrap gap-x-4">
          {checks.map(({ agent }) => (
            <TryInOptimize key={agent} agent={agent} row={row} />
          ))}
        </div>
      )}
      {row &&
        disc.level < discMaxLevel[disc.rarity] &&
        checks.map(({ agent }) => (
          <CompareLevels key={agent} row={row} agent={agent} />
        ))}
    </div>
  )
}

function CompareLevels({
  row,
  agent,
}: {
  row: DiscReview
  agent: CharacterKey
}) {
  const { t } = useTranslation(['disc', 'charNames_gen'])
  const work = useDiscComparisons(agent)
  const [open, setOpen] = useState(false)
  // A prepared setup is stable across flag changes. Keep only the last
  // measurement seen here. After a reload we know the stats, not the setup.
  const [seen, setSeen] = useState<{
    level: number
    setup: DiscAdviceSetup
    note?: 'unknownSetup' | 'changed'
  }>()
  const level = work?.results.get(row.id)?.upgrade?.disc.level
  if (
    work &&
    level !== undefined &&
    (level !== seen?.level || work.setup !== seen.setup)
  ) {
    const known =
      seen && (level === seen.level || row.preceding?.level === seen.level)
    setSeen({
      level,
      setup: work.setup,
      note: !known
        ? 'unknownSetup'
        : work.setup !== seen.setup
          ? 'changed'
          : undefined,
    })
  }
  if (row.source !== 'upgraded' || !work || (!open && level === undefined))
    return null
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        className="text-primary underline max-md:min-h-11 pointer-coarse:min-h-11"
        onClick={() => setOpen(!open)}
      >
        {t('leveling.compare', { name: t(`charNames_gen:${agent}`) })}
      </button>
      {open && (
        <Suspense fallback={<AdviceLoading />}>
          <Leveling row={row} work={work} note={seen?.note} />
        </Suspense>
      )}
    </div>
  )
}

function Reason({ check }: { check: DiscAdvice['checks'][number] }) {
  const { t, i18n } = useTranslation(['disc', 'charNames_gen'])
  const {
    agent,
    useful,
    fits,
    otherSet,
    trial,
    lockReason,
    profileComplete,
    comparison,
  } = check
  const work = useDiscComparisons(agent)
  const { goals, missing } = useDiscWatches()
  const goal = goals.get(agent)
  const name = t(`charNames_gen:${agent}`)
  return (
    <div className="text-muted-foreground">
      {goal && <GoalWatch goal={goal} />}
      {lockReason ? (
        <p>{t(`advice.${lockReason}`)}</p>
      ) : otherSet ? (
        <p>{t('strictness.otherMatch')}</p>
      ) : (
        fits && <p>{t('advice.match')}</p>
      )}
      {check.rules
        .filter((result) => result.matched)
        .map((result) => (
          <RuleResult key={result.rule.name} result={result} />
        ))}
      {check.rules.some((result) => !result.matched) && (
        <details>
          <summary className="cursor-pointer text-foreground max-md:py-3 pointer-coarse:py-3">
            {t('rules.unmetTitle')}
          </summary>
          {check.rules
            .filter((result) => !result.matched)
            .map((result) => (
              <RuleResult key={result.rule.name} result={result} />
            ))}
        </details>
      )}
      {check.belowCutoff !== undefined && (
        <p>{t('strictness.below', { chance: check.belowCutoff })}</p>
      )}
      {(fits || otherSet) && useful.length > 0 && (
        <p>
          {t('advice.useful', {
            stats: getListFormat(i18n.resolvedLanguage, {
              type: 'unit',
            }).format(useful.map(discStatName)),
          })}
        </p>
      )}
      {comparison.status === 'done' ? (
        work?.target && (
          <Suspense fallback={<AdviceLoading />}>
            <Outcome
              target={work.target}
              upgrade={comparison.upgrade}
              minimum={work.setup.minimum}
            />
          </Suspense>
        )
      ) : !(
          comparison.status === 'unavailable' &&
          (trial.status === 'noDiscs' || trial.status === 'unavailable')
        ) ? (
        <p>
          {t(`advice.${comparison.status}`)}{' '}
          {comparison.status === 'failed' && work && (
            <button
              type="button"
              className="text-primary underline max-md:min-h-11 pointer-coarse:min-h-11"
              onClick={work.retry}
            >
              {t('advice.retry', { name })}
            </button>
          )}
        </p>
      ) : null}
      {missing.has(agent) ? null : trial.status === 'noDiscs' ? (
        <p>
          {t('farming.rolls.noDiscs')}{' '}
          <Link
            className="inline-flex items-center text-primary underline max-md:min-h-11 pointer-coarse:min-h-11"
            to={`/characters/${agent}`}
          >
            {t('advice.setup', { name })}
          </Link>
        </p>
      ) : trial.status !== 'done' ? (
        <p>{t(`farming.rolls.${trial.status}`)}</p>
      ) : (
        !profileComplete && (
          <p>
            {trial.leftOut
              ? t('farming.rolls.skipped', {
                  stat: discStatName(trial.leftOut),
                })
              : t('farming.missing')}
          </p>
        )
      )}
    </div>
  )
}
