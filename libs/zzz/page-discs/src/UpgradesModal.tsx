import { defaultTeam } from '@zenless-companion/zzz/db'
import { useTeam } from '@zenless-companion/zzz/db-ui'
import { ValidatedTeams } from '@zenless-companion/zzz/db-ui/validated-teams'
import { OptTargetLabel, targetUnit } from '@zenless-companion/zzz/formula-ui'
import {
  type AgentCheck,
  AgentTargetProvider,
  type AgentUpgrades,
  findAgentUpgrades,
  hasGear,
  TargetMetric,
  UpgradeBasis,
  UpgradeMethod,
  UpgradeResults,
  UpgradeRow,
  useAgentChecks,
  useUpgradeWork,
} from '@zenless-companion/zzz/formula-ui/upgrades'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  canBeat,
  compareUpgrades,
  type Upgrade,
} from '@zenless-companion/zzz/solver'
import { useCharacterNames } from '@zenless-companion/zzz/ui/character'
import { optimizeAddress } from '@zenless-companion/zzz/util'
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { memo, Suspense, useId, useMemo, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { DiscListModal } from './DiscListModal'

/** What the selected discs would do for each Agent. Works only while open. */
export function UpgradesModal({
  discIds,
  onHide,
}: {
  discIds: readonly string[]
  onHide: () => void
}) {
  const { t } = useTranslation('upgrades')
  return (
    <DiscListModal title={t('title')} onClose={onHide}>
      <div className="flex flex-col gap-3">
        <p>{t('agents.intro')}</p>
        <div className="[&_ul]:list-disc">
          <UpgradeMethod />
        </div>
        <ValidatedTeams>
          <Results discIds={discIds} />
        </ValidatedTeams>
      </div>
    </DiscListModal>
  )
}

function Results({ discIds }: { discIds: readonly string[] }) {
  const { t } = useTranslation('upgrades')
  const checks = useAgentChecks(discIds)
  // Agents without a disc to compare only need a look at their target.
  const work = useMemo(() => {
    const geared = checks.filter(hasGear)
    return [
      ...geared.filter(({ discs }) => discs.length),
      ...geared.filter(({ discs }) => !discs.length),
    ]
  }, [checks])
  const results = useUpgradeWork(work, findAgentUpgrades)
  const { rows, hidden } = useMemo(() => {
    const all = work.flatMap((check) =>
      (results.get(check)?.found ?? []).flatMap((agent) =>
        agent.upgrades.map((upgrade): Row => ({ agent, upgrade }))
      )
    )
    const rows = all
      .filter(({ upgrade }) => canBeat(upgrade))
      .sort((a, b) => compareUpgrades(a.upgrade, b.upgrade))
    return { rows, hidden: all.length - rows.length }
  }, [work, results])

  const finished = work.filter((check) => {
    const state = results.get(check)?.state
    return state && state !== 'working'
  })
  const done = finished.length === work.length
  const failed = finished.filter(
    (check) => results.get(check)?.state === 'failed'
  )
  const inactive = finished.filter((check) => {
    const [agent] = results.get(check)?.found ?? []
    return agent && !agent.target.available
  })
  const compared = finished.filter(
    (check) =>
      check.discs.length && !failed.includes(check) && !inactive.includes(check)
  )
  const status = !checks.length
    ? t('agents.noAgents')
    : !discIds.length
      ? t('agents.noDiscs')
      : done
        ? [
            t('agents.checked', {
              discs: t('agents.discs', { count: discIds.length }),
              agents: t('agents.agents', { count: compared.length }),
            }),
            t('agents.better', { count: rows.length }),
          ].join(' ')
        : t('checking')
  return (
    <>
      <LeftOut
        missingGear={checks.filter((check) => !hasGear(check))}
        missingTarget={inactive}
        excluded={work.filter(
          (check) => !check.discs.length && !inactive.includes(check)
        )}
        failed={failed}
      />
      <UpgradeResults
        status={status}
        progress={done ? undefined : finished.length / work.length}
        progressText={
          <Trans
            t={t}
            i18nKey="agents.progress"
            values={{ done: finished.length, total: work.length }}
            components={{ strong: <strong /> }}
          />
        }
        items={rows}
      >
        {({ agent, upgrade }) => (
          <AgentRow
            key={`${agent.check.key}:${upgrade.disc.id}`}
            agent={agent}
            upgrade={upgrade}
          />
        )}
      </UpgradeResults>
      {done && hidden > 0 && (
        <p className="text-muted-foreground text-sm">
          <Trans
            t={t}
            i18nKey="agents.notListed"
            count={hidden}
            components={{ strong: <strong /> }}
          />
        </p>
      )}
    </>
  )
}

/** Names the Agents without results, and what they are missing. */
function LeftOut(
  reasons: Record<
    'missingGear' | 'missingTarget' | 'excluded' | 'failed',
    AgentCheck[]
  >
) {
  const { t } = useTranslation('upgrades')
  const { names } = useCharacterNames()
  const titleId = useId()
  const { missingGear, missingTarget, excluded, failed } = reasons
  const notes = Object.entries({ missingGear, missingTarget, excluded, failed })
    .filter(([, checks]) => checks.length)
    .map(([reason, checks]) => [
      reason,
      checks.map(({ key }) => names[key]).join(', '),
    ])
  if (!notes.length) return null
  return (
    <fieldset aria-labelledby={titleId} className="text-sm">
      <p id={titleId} className="font-semibold text-heading">
        {t('agents.leftOut')}
      </p>
      <ul className="list-disc pl-5 text-muted-foreground">
        {notes.map(([reason, agents]) => (
          <li key={reason}>{t(`agents.${reason}`, { agents })}</li>
        ))}
      </ul>
    </fieldset>
  )
}

type Row = { agent: AgentUpgrades; upgrade: Upgrade }

const AgentRow = memo(function AgentRow({ agent, upgrade }: Row) {
  const { t } = useTranslation('upgrades')
  const { names } = useCharacterNames()
  const [open, setOpen] = useState(false)
  const basisId = useId()
  const { key } = agent.check
  if (!agent.target.available) return null
  return (
    <UpgradeRow
      upgrade={upgrade}
      unit={targetUnit(agent.target)}
      agent={names[key]}
      target={
        <div className="text-sm">
          <span className="text-muted-foreground">{t('row.target')} </span>
          <Suspense fallback="…">
            <AgentTargetProvider agent={agent}>
              <OptTargetLabel target={agent.target} inline />
            </AgentTargetProvider>
          </Suspense>
          {' · '}
          <TargetMetric target={agent.target} />
        </div>
      }
      action={
        <>
          <div className="flex flex-wrap gap-x-2">
            <Button
              variant="ghost"
              aria-expanded={open}
              aria-controls={open ? basisId : undefined}
              onClick={() => setOpen(!open)}
              className="h-auto min-h-9 whitespace-normal text-left pointer-coarse:min-h-11"
            >
              {t('row.basis', { agent: names[key] })}
              {open ? <ChevronUpIcon /> : <ChevronDownIcon />}
            </Button>
            <Button
              variant="link"
              asChild
              className="h-auto min-h-9 whitespace-normal text-left pointer-coarse:min-h-11"
            >
              <Link to={optimizeAddress(key)}>
                {t('row.open', { agent: names[key] })}
              </Link>
            </Button>
          </div>
          {open && (
            <div id={basisId}>
              <Suspense fallback="…">
                <AgentTargetProvider agent={agent}>
                  <Basis agent={agent} current={upgrade.current} />
                </AgentTargetProvider>
              </Suspense>
            </div>
          )}
        </>
      }
    />
  )
})

function Basis({ agent, current }: { agent: AgentUpgrades; current: number }) {
  const { key } = agent.check
  const team = useTeam(key) ?? defaultTeam(key)
  return (
    <UpgradeBasis
      target={agent.target}
      current={current}
      team={team}
      bangboo={agent.bangboo}
    />
  )
}
