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
  UpgradeBasis,
  UpgradeHeading,
  UpgradeList,
  UpgradeRow,
  UpgradeStatus,
  useAgentChecks,
  useUpgradeWork,
} from '@zenless-companion/zzz/formula-ui/upgrades'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  canBeat,
  compareUpgrades,
  type Upgrade,
} from '@zenless-companion/zzz/solver'
import { optimizeAddress } from '@zenless-companion/zzz/util'
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { Suspense, useId, useMemo, useState } from 'react'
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
  // The Agent with the largest gain comes first.
  const { groups, upgrades, hidden } = useMemo(() => {
    let checked = 0
    const groups = work
      .flatMap((check): Group | [] => {
        // An Agent's results come in several steps.
        const found = results.get(check)?.found ?? []
        const all = found.flatMap(({ upgrades }) => upgrades)
        checked += all.length
        const upgrades = all.filter(canBeat).sort(compareUpgrades)
        return upgrades.length ? { agent: found[0], upgrades } : []
      })
      .sort((a, b) => compareUpgrades(a.upgrades[0], b.upgrades[0]))
    const upgrades = groups.flatMap(({ upgrades }) => upgrades)
    return { groups, upgrades, hidden: checked - upgrades.length }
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
            t('agents.better', { count: upgrades.length }),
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
      <UpgradeStatus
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
      />
      {!!groups.length && (
        <div className="@container flex flex-col gap-6">
          <div className="-mb-4">
            <UpgradeHeading upgrades={upgrades} />
          </div>
          {groups.map(({ agent, upgrades }) => (
            <AgentGroup
              key={agent.check.key}
              agent={agent}
              upgrades={upgrades}
            />
          ))}
        </div>
      )}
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
  const { t: agentName } = useTranslation('charNames_gen')
  const titleId = useId()
  const { missingGear, missingTarget, excluded, failed } = reasons
  const notes = Object.entries({ missingGear, missingTarget, excluded, failed })
    .filter(([, checks]) => checks.length)
    .map(([reason, checks]) => [
      reason,
      checks.map(({ key }) => agentName(key)).join(', '),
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

type Group = { agent: AgentUpgrades; upgrades: Upgrade[] }

/** An Agent with their target, and the discs that can raise it. */
function AgentGroup({ agent, upgrades }: Group) {
  const { t } = useTranslation('upgrades')
  const { t: agentName } = useTranslation('charNames_gen')
  const [open, setOpen] = useState(false)
  const nameId = useId()
  const basisId = useId()
  const { key } = agent.check
  if (!agent.target.available) return null
  const name = agentName(key)
  const unit = targetUnit(agent.target)
  return (
    <section aria-labelledby={nameId} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h3 id={nameId} className="font-semibold text-heading text-lg">
            {name}
          </h3>
          <div className="text-sm">
            <Suspense fallback="…">
              <AgentTargetProvider agent={agent}>
                <OptTargetLabel target={agent.target} inline />
              </AgentTargetProvider>
            </Suspense>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-2 max-sm:-ml-3">
          <Button
            variant="ghost"
            aria-label={t('agents.setupOf', { agent: name })}
            aria-expanded={open}
            aria-controls={open ? basisId : undefined}
            onClick={() => setOpen(!open)}
            className="pointer-coarse:h-11"
          >
            {t('agents.setup')}
            {open ? <ChevronUpIcon /> : <ChevronDownIcon />}
          </Button>
          <Button variant="link" asChild className="pointer-coarse:h-11">
            <Link
              to={optimizeAddress(key)}
              aria-label={t('agents.openOf', { agent: name })}
            >
              {t('agents.open')}
            </Link>
          </Button>
        </div>
      </div>
      {open && (
        <div id={basisId} className="pb-1">
          <Suspense fallback="…">
            <AgentTargetProvider agent={agent}>
              <Basis agent={agent} current={upgrades[0].current} />
            </AgentTargetProvider>
          </Suspense>
        </div>
      )}
      <UpgradeList items={upgrades} pageSize={5}>
        {(upgrade) => (
          <UpgradeRow key={upgrade.disc.id} upgrade={upgrade} unit={unit} />
        )}
      </UpgradeList>
    </section>
  )
}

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
