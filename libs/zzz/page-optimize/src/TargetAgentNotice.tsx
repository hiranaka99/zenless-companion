import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { TargetAgentIssue } from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { InfoIcon, TriangleAlertIcon } from 'lucide-react'
import { type RefObject, useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { MemberLink } from './MemberLink'
import type { OptTargetHandle } from './OptTargetRow'
import { focusTargetButton, searchRequirementsId } from './optimizeSections'
import { TargetChoiceContext, useTargetAgent } from './targetChoice'

/**
 * Says whose setup the search uses if it isn't the Agent's own, or why the
 * target that the player chose can't be used. The same place on both tabs.
 */
export function TargetAgentNotice({
  ownSetup,
  targetRef,
}: {
  /** Shown where the own setup is, which the search doesn't use then. */
  ownSetup: boolean
  targetRef: RefObject<OptTargetHandle | null>
}) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const { key } = useCharacterContext()!
  const { agent: chosen, issue } = useContext(TargetChoiceContext)
  const used = useTargetAgent()
  if (chosen && issue)
    return <TargetIssue agent={chosen} issue={issue} targetRef={targetRef} />
  if (!used) return null
  return (
    <div role="note" className="flex gap-3 border-t py-3">
      <InfoIcon
        aria-hidden
        className="mt-0.5 size-5 shrink-0 text-muted-foreground"
      />
      <div className="min-w-0">
        <p>
          {t(`targetAgent.${ownSetup ? 'unusedSetup' : 'usedSetup'}`, {
            agent: t(`charNames_gen:${used}`),
            geared: t(`charNames_gen:${key}`),
          })}
        </p>
        <MemberLink characterKey={used} named />
      </div>
    </div>
  )
}

function TargetIssue({
  agent,
  issue,
  targetRef,
}: {
  agent: CharacterKey
  issue: TargetAgentIssue
  targetRef: RefObject<OptTargetHandle | null>
}) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const { database } = useDatabaseContext()
  const { key } = useCharacterContext()!
  const geared = t(`charNames_gen:${key}`)
  const names = { geared, member: t(`charNames_gen:${agent}`) }
  return (
    <div
      id={searchRequirementsId}
      tabIndex={-1}
      role="alert"
      className="flex scroll-my-32 gap-3 border-t py-3"
    >
      <TriangleAlertIcon
        aria-hidden
        className="mt-0.5 size-5 shrink-0 text-destructive"
      />
      <div className="min-w-0 space-y-2">
        <p className="font-semibold">
          {t('targetAgent.lost', { agent: names.member })}
        </p>
        <p>
          {t(`targetAgent.issue.${issue}`, names)}{' '}
          {issue === 'leftSquad'
            ? t('targetAgent.addBack', names)
            : t(`targetAgent.fix.${issue}`, names)}{' '}
          {t('targetAgent.kept')}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => targetRef.current?.click()}
            className="h-11"
          >
            {t('targetAgent.choose')}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              // This button goes away.
              focusTargetButton()
              database.teams.setTargetAgent(key, undefined)
            }}
            className="h-11"
          >
            {t('targetAgent.useOwn', { agent: geared })}
          </Button>
          {/* Only the squad of this page can take them back. */}
          {issue !== 'leftSquad' && <MemberLink characterKey={agent} named />}
        </div>
      </div>
    </div>
  )
}
