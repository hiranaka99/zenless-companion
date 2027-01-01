import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import { type CharacterKey, discMaxLevel } from '@zenless-companion/zzz/consts'
import type { DiscReview, ICachedDisc } from '@zenless-companion/zzz/db'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { useCombinationFailed } from '@zenless-companion/zzz/page-optimize/combinations'
import type { DiscAdvice } from '@zenless-companion/zzz/solver/disc-advice'
import {
  blockedReason,
  DiscStat,
  DiscStatList,
  UpgradeChance,
  upgradeOdds,
} from '@zenless-companion/zzz/ui/disc'
import {
  type DiscAdviceSetup,
  useDiscComparisons,
  useDiscWatches,
} from '@zenless-companion/zzz/ui/disc-advice'
import { ChevronDownIcon } from 'lucide-react'
import { lazy, type ReactNode, Suspense, useId, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { TryInOptimize } from './DiscPin'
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
  identity,
  advice,
  disc,
  row,
  references,
}: {
  advice: DiscAdvice
  identity: string
  references: ReadonlyMap<string, string[]>
  disc: ICachedDisc
  row: DiscReview
}) {
  const { t } = useTranslation(['disc', 'charNames_gen'])
  const [expanded, setExpanded] = useState(false)
  const details = useId()
  const { primary, alternatives, checks } = advice
  const failed = useCombinationFailed(disc)
  if (!checks.length) return null
  return (
    <>
      <Verdict advice={advice}>
        {!expanded && checks.some(({ agent }) => failed(agent)) && (
          <p role="status" className="text-destructive">
            {t('combinations.failedBrief')}
          </p>
        )}
        <button
          type="button"
          className="inline-flex items-center gap-1 py-1 text-primary hover:underline max-md:min-h-11 pointer-coarse:min-h-11"
          aria-label={`${t('advice.details')} · ${identity}`}
          aria-controls={details}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {t('advice.details')}
          <ChevronDownIcon
            aria-hidden
            className={expanded ? 'size-4 rotate-180' : 'size-4'}
          />
        </button>
      </Verdict>
      {/* Keep measurement history and ongoing checks mounted while folded. */}
      <div id={details} hidden={!expanded} className="order-last col-span-full">
        <div className="grid gap-x-6 gap-y-5 rounded-lg bg-muted/40 p-4 @2xl:grid-cols-2">
          {[
            ...(primary ? [primary] : []),
            ...alternatives,
            ...checks.filter((check) => !check.verdict),
          ].map((check) => {
            const { agent, comparison } = check
            const name = t(`charNames_gen:${agent}`)
            return (
              <div key={agent} className="min-w-0 space-y-2">
                <h4 className="font-semibold text-heading">
                  {alternatives.includes(check)
                    ? t('advice.also', { name })
                    : name}
                </h4>
                <Reason check={check} primary={check === primary} />
                {(comparison.status === 'done' ||
                  comparison.status === 'reserved') && (
                  <Suspense fallback={<AdviceLoading />}>
                    <Combination
                      references={references}
                      row={row}
                      disc={disc}
                      agent={agent}
                      lostSet={comparison.upgrade?.swap.lostSet}
                    />
                  </Suspense>
                )}
                <TryInOptimize agent={agent} row={row} />
                {disc.level < discMaxLevel[disc.rarity] && (
                  <CompareLevels row={row} agent={agent} />
                )}
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}

function Verdict({
  advice: { primary, verdict, pendingLock },
  children,
}: {
  advice: DiscAdvice
  children?: ReactNode
}) {
  const { t } = useTranslation(['disc', 'charNames_gen'])
  return (
    <div className="flex items-start gap-3">
      {primary && (
        <img
          className="size-12 shrink-0"
          alt=""
          src={characterSelections[primary.agent]}
        />
      )}
      <div className="min-w-0 space-y-1">
        {primary && verdict ? (
          <>
            <strong className="block text-lg leading-tight text-heading">
              {t(
                verdict === 'lock' && !pendingLock
                  ? 'advice.confirmed'
                  : `advice.${verdict}`
              )}{' '}
              · {t(`charNames_gen:${primary.agent}`)}
            </strong>
            <MatchReason check={primary} primary />
          </>
        ) : verdict === 'noMatch' ? (
          <>
            <strong>{t('advice.noMatch')}</strong>
            <p>{t('advice.scope')}</p>
          </>
        ) : (
          <>
            <strong className="block">{t('advice.incomplete')}</strong>
            <p>{t('advice.incompleteHint')}</p>
          </>
        )}
        {children}
      </div>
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
  const label = t('leveling.compare')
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
        aria-label={`${label} · ${t(`charNames_gen:${agent}`)}`}
        aria-expanded={open}
        className="text-primary underline max-md:min-h-11 pointer-coarse:min-h-11"
        onClick={() => setOpen(!open)}
      >
        {label}
      </button>
      {open && (
        <Suspense fallback={<AdviceLoading />}>
          <Leveling row={row} work={work} note={seen?.note} />
        </Suspense>
      )}
    </div>
  )
}

type Check = DiscAdvice['checks'][number]

function MatchReason({ check, primary }: { check: Check; primary?: boolean }) {
  const { t } = useTranslation('disc')
  const { matchedRule, gain, comparison } = check
  const upgrade = primary ? comparison.upgrade : undefined
  const odds = upgradeOdds(upgrade)
  const reason = !odds && upgrade && blockedReason(upgrade)
  const fillsSlot = !!upgrade && !upgrade.equipped
  return (
    <>
      {matchedRule ? (
        <p className="wrap-anywhere">
          {t('advice.rule', { name: matchedRule.name })}
        </p>
      ) : gain === 'immediate' && fillsSlot ? null : gain === 'potential' &&
        odds ? (
        !odds.possible && <p>{t('advice.combinationPotential')}</p>
      ) : !gain && check.useful.length ? (
        <p>
          <Trans
            t={t}
            i18nKey="advice.usefulMatch"
            components={{ stats: <DiscStatList stats={check.useful} /> }}
          />
        </p>
      ) : (
        <p>{t(`advice.${gain ?? 'guideMatch'}`)}</p>
      )}
      {odds ? (
        <UpgradeChance odds={odds} fillsSlot={fillsSlot} />
      ) : (
        fillsSlot && (
          <p
            className={
              gain === 'immediate' ? 'font-semibold text-positive' : undefined
            }
          >
            {t('advice.fillsSlot')}
          </p>
        )
      )}
      {reason && <p>{t(reason)}</p>}
      {!odds &&
        upgrade?.eligibleBest !== undefined &&
        upgrade.kind === 'unknown' && <p>{t('advice.pendingSubstat')}</p>}
    </>
  )
}

function Reason({ check, primary }: { check: Check; primary?: boolean }) {
  const { t } = useTranslation(['disc', 'charNames_gen'])
  const { agent, useful, fits, trial, profileComplete, comparison } = check
  const work = useDiscComparisons(agent)
  const { missing } = useDiscWatches()
  const absent = missing.get(agent)
  const name = t(`charNames_gen:${agent}`)
  return (
    <div className="space-y-1 text-muted-foreground">
      {absent && (
        <p>{t('goalWatch.missing', { name: t(`charNames_gen:${absent}`) })}</p>
      )}
      {!primary && check.verdict && check.verdict !== 'lock' && (
        <MatchReason check={check} />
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
      {fits && useful.length > 0 && (
        <p>
          <Trans
            t={t}
            i18nKey={check.manualSubstats ? 'guide.useful' : 'advice.useful'}
            components={{ stats: <DiscStatList stats={useful} /> }}
          />
        </p>
      )}
      {comparison.status === 'done' ? (
        work?.target && (
          <Suspense fallback={<AdviceLoading />}>
            <Outcome
              target={work.target}
              upgrade={comparison.upgrade}
              primary={!!primary}
              minimum={work.setup.minimum}
            />
          </Suspense>
        )
      ) : !(
          comparison.status === 'unavailable' &&
          (check.manualSubstats
            ? !work
            : trial.status === 'noDiscs' || trial.status === 'unavailable')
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
      {absent || check.manualSubstats ? null : trial.status === 'noDiscs' ? (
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
            {trial.leftOut ? (
              <Trans
                t={t}
                i18nKey="farming.rolls.skipped"
                components={{ stat: <DiscStat statKey={trial.leftOut} /> }}
              />
            ) : (
              t('farming.missing')
            )}
          </p>
        )
      )}
    </div>
  )
}
