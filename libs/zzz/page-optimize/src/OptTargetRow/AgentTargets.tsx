import { groupedValue } from '@zenless-companion/common/util'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { teamCharacterKeys } from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDatabaseContext,
  useTeamSlice,
} from '@zenless-companion/zzz/db-ui'
import { OptTargetLabel, targetUnit } from '@zenless-companion/zzz/formula-ui'
import {
  AgentTargetProvider,
  type AgentTargetState,
  TargetMetric,
  useAgentTargets,
} from '@zenless-companion/zzz/formula-ui/upgrades'
import { Button } from '@zenless-companion/zzz/kit/button'
import { CheckIcon } from 'lucide-react'
import { Suspense, useContext, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { MemberLink } from '../MemberLink'
import { focusTargetButton } from '../optimizeSections'
import { PickerBody, PickerDialog } from '../PickerDialog'
import { TargetChoiceContext, useTargetAgent } from '../targetChoice'

/** Lets the player choose whose target the Agent's gear is for. */
export function AgentTargets({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const { key } = useCharacterContext()!
  const { database } = useDatabaseContext()
  const chosen = useRef(false)
  function choose(agent: CharacterKey) {
    chosen.current = true
    onClose()
    database.teams.setTargetAgent(key, agent === key ? undefined : agent)
  }
  return (
    <PickerDialog
      open={open}
      onClose={onClose}
      title={t('targetAgent.title')}
      closeLabel={t('targetAgent.close')}
      onExited={() => {
        // It names the target now. What opened this can be gone.
        if (chosen.current) focusTargetButton()
        chosen.current = false
      }}
    >
      <PickerBody>
        <p className="mb-2 text-muted-foreground text-sm">
          {t('targetAgent.help', { agent: t(`charNames_gen:${key}`) })}
        </p>
        <SquadTargets onChoose={choose} />
      </PickerBody>
    </PickerDialog>
  )
}

/** Mounted only while the dialog is open, as it calculates every target. */
function SquadTargets({
  onChoose,
}: {
  onChoose: (agent: CharacterKey) => void
}) {
  const { t } = useTranslation('page_optimize')
  const { key } = useCharacterContext()!
  const members = useTeamSlice(key, teamCharacterKeys)
  const targets = useAgentTargets(key, members)
  const { agent: chosen } = useContext(TargetChoiceContext)
  const used = useTargetAgent() ?? chosen ?? key
  return (
    <>
      <ul aria-label={t('targetAgent.agents')}>
        {targets.map((target) => (
          <AgentTarget
            key={target.key}
            geared={key}
            target={target}
            used={used === target.key}
            onChoose={onChoose}
          />
        ))}
      </ul>
      {members.length < 2 && (
        <p className="mt-2 text-sm">{t('targetAgent.addTeammates')}</p>
      )}
    </>
  )
}

function AgentTarget({
  geared,
  target: { key, issue, result, failed },
  used,
  onChoose,
}: {
  geared: CharacterKey
  target: AgentTargetState
  used: boolean
  onChoose: (agent: CharacterKey) => void
}) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const nameId = useId()
  const buttonId = useId()
  const own = key === geared
  const agent = t(`charNames_gen:${key}`)
  const reason =
    issue ?? (result && !result.target.available ? 'noTarget' : undefined)
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t py-3 first:border-t-0">
      <div className="min-w-0 flex-[1_1_14rem] [overflow-wrap:anywhere]">
        <h3 id={nameId} className="font-semibold">
          {t(own ? 'targetAgent.own' : 'targetAgent.of', { agent })}
        </h3>
        {result && (
          <Suspense fallback="…">
            <AgentTargetProvider
              agent={{
                check: { key },
                target: result.target,
                calc: result.calc,
              }}
            >
              <OptTargetLabel target={result.target} inline />
            </AgentTargetProvider>
          </Suspense>
        )}
        {result?.value !== undefined && (
          <div className="tabular-nums">
            <TargetMetric target={result.target} />{' '}
            <strong>
              {groupedValue(result.value, targetUnit(result.target))}
            </strong>
          </div>
        )}
        {!issue && !result && (
          <div role="status" className="text-muted-foreground">
            {t(failed ? 'targetAgent.failed' : 'targetAgent.loading')}
          </div>
        )}
        {reason && (
          <div className="text-destructive text-sm">
            {t(`targetAgent.issue.${reason}`, {
              member: agent,
              geared: t(`charNames_gen:${geared}`),
            })}
          </div>
        )}
      </div>
      {used ? (
        <span className="flex items-center gap-1.5 text-sm">
          <CheckIcon aria-hidden className="size-4 text-positive" />
          {t('targetAgent.inUse')}
        </span>
      ) : (
        // The own target can always be used. The page says what it lacks.
        (own || (result && !reason)) && (
          <Button
            id={buttonId}
            variant="outline"
            aria-labelledby={`${buttonId} ${nameId}`}
            onClick={() => onChoose(key)}
            className="h-11"
          >
            {t('targetAgent.use')}
          </Button>
        )
      )}
      {reason && !own && <MemberLink characterKey={key} named />}
    </li>
  )
}
