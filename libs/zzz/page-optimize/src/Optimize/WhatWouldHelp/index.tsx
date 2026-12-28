import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { useCharacterContext, useTeam } from '@zenless-companion/zzz/db-ui'
import {
  type AgentSetup,
  SetupOwnerTag,
  type SquadMember,
  targetUnit,
  useEquippedOptTargetValue,
  useResolvedOptTarget,
  useSetupOwner,
} from '@zenless-companion/zzz/formula-ui'
import {
  UpgradeBasis,
  useAgentSetup,
} from '@zenless-companion/zzz/formula-ui/upgrades'
import { Progress } from '@zenless-companion/zzz/kit/progress'
import { type RefObject, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { HelpDetails } from '../../HelpDetails'
import type { OptTargetHandle } from '../../OptTargetRow'
import { useTargetAgent } from '../../targetChoice'
import {
  ExpandablePanel,
  MissingInput,
  MissingTarget,
} from '../ExpandablePanel'
import { useBangbooEffect } from '../useBangbooEffect'
import { agentGroups } from './agentGroups'
import { type ChangeGroup, ChangeGroups } from './ChangeGroups'
import { discGroups } from './discGroups'
import { TrialWengine } from './TrialWengine'
import { useTrialResults } from './useTrialResults'

type Props = {
  targetRef: RefObject<OptTargetHandle | null>
  openSetup: (section: string) => void
}

/**
 * What single changes to the open Agent's build do for the target, without
 * making them. Works only while open.
 */
export function WhatWouldHelp(props: Props) {
  const { t } = useTranslation('whatWouldHelp')
  return (
    <ExpandablePanel title={t('title')}>
      <Content {...props} />
    </ExpandablePanel>
  )
}

function Content({ targetRef, openSetup }: Props) {
  const { t } = useTranslation('whatWouldHelp')
  const { key } = useCharacterContext()!
  const target = useResolvedOptTarget()
  const current = useEquippedOptTargetValue()
  const agent = useTargetAgent()
  const owner = useSetupOwner()!
  const team = useTeam(owner)
  const setup = useAgentSetup(owner)
  const bangboo = useBangbooEffect()
  const geared = setup && squadMember(setup, key)
  if (!geared || !team) return null
  const { discs, wengine } = geared
  const missingGear = !(discs.length && wengine) && (
    <MissingInput
      message={t(
        discs.length
          ? 'agent.missingWengine'
          : wengine
            ? 'discs.missing'
            : 'missingGear'
      )}
      action={t('chooseGear')}
      onClick={() => openSetup('eq')}
    />
  )
  if (!target.available)
    return (
      <div role="status" className="flex flex-col items-start gap-3">
        <MissingTarget
          message={t(target.ref ? 'inactiveTarget' : 'missingTarget')}
          targetRef={targetRef}
        />
        {missingGear}
      </div>
    )
  return (
    <>
      <SetupOwnerTag>
        <UpgradeBasis
          agent={agent}
          target={target}
          current={current}
          team={team}
          bangboo={bangboo}
        />
      </SetupOwnerTag>
      {missingGear}
      <HelpDetails title={t('calculationDetails')}>
        <p>{t('intro')}</p>
        <p>{t('versusCandidates')}</p>
        <p>{t('relative')}</p>
        {!!discs.length && <p>{t('discs.stay')}</p>}
      </HelpDetails>
      <Changes setup={setup} geared={geared} />
      <TrialWengine setup={setup} geared={geared} />
    </>
  )
}

/** The Agent whose gear changes, who can be in another Agent's squad. */
const squadMember = ({ agent, teammates }: AgentSetup, key: CharacterKey) =>
  [agent, ...teammates].find(({ character }) => character.key === key)

/**
 * Every group whose changes don't need any input from the player. A group that
 * needs a missing piece of gear is left out.
 */
const allGroups = (setup: AgentSetup, geared: SquadMember): ChangeGroup[] => [
  ...discGroups(geared),
  ...agentGroups(setup, geared),
]

/** Lists them with one shared progress. */
function Changes({
  setup,
  geared,
}: {
  setup: AgentSetup
  geared: SquadMember
}) {
  const { t } = useTranslation('whatWouldHelp')
  const unit = targetUnit(useResolvedOptTarget())
  const groups = useMemo(() => allGroups(setup, geared), [setup, geared])
  const changes = useMemo(
    () => groups.flatMap(({ rows }) => rows.map(({ change }) => change)),
    [groups]
  )
  const { results, state } = useTrialResults(setup, changes)
  const count = changes.length
  if (!count) return null
  return (
    <>
      <p role="status" className="font-semibold">
        {state === 'working'
          ? t('calculating')
          : state === 'failed'
            ? t('failed')
            : t('calculated', { count })}
      </p>
      {/* Keeps its height, so that the groups don't move after an edit. */}
      <div className="h-2">
        {state === 'working' && (
          <Progress
            aria-label={t('progress')}
            value={(results.size / count) * 100}
          />
        )}
      </div>
      {state !== 'failed' && (
        <ChangeGroups groups={groups} results={results} unit={unit} />
      )}
    </>
  )
}
