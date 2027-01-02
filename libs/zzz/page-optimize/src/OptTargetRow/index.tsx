import { teamCharacterKeys } from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useTargetSetting,
  useTeamSlice,
} from '@zenless-companion/zzz/db-ui'
import {
  SetupOwnerTag,
  useResolvedOptTarget,
} from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { useBelow } from '@zenless-companion/zzz/ui/inventory-grid'
import { ListPlusIcon, SlidersHorizontalIcon, UsersIcon } from 'lucide-react'
import { memo, type Ref, useContext, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { targetOptionsId } from '../optimizeSections'
import { TargetChoiceContext, useTargetAgent } from '../targetChoice'
import { AgentTargets } from './AgentTargets'
import { CritModeSelector } from './CritModeSelector'
import { HitList } from './HitList'
import { HitOptions } from './HitOptions'
import { OptSelector, type OptTargetHandle } from './OptSelector'

export type { OptTargetHandle } from './OptSelector'

/** Two members, so another one than the Agent */
const hasTeammates = (team: Parameters<typeof teamCharacterKeys>[0]) =>
  teamCharacterKeys(team).length > 1

/**
 * The row of the target, with its options below. Phones fold the metric and hit
 * mode away. The options of several hits are in the list of hits. Another
 * Agent's target has no controls here: their own page is where it is set up.
 */
export const OptTargetRow = memo(function OptTargetRow({
  targetRef,
}: {
  targetRef?: Ref<OptTargetHandle>
}) {
  const { t } = useTranslation('page_optimize')
  const phone = useBelow('sm')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const chosen = useContext(TargetChoiceContext).agent
  const agent = useTargetAgent() ?? chosen
  const key = useCharacterContext()!.key
  const teammates = useTeamSlice(key, hasTeammates)
  const mode = useTargetSetting(key, 'critMode')
  const { hits, several } = useResolvedOptTarget()
  const id = useId()
  const addHits = !several && (
    <Button
      variant="outline"
      onClick={() => setEditing(true)}
      className="h-11 lg:h-9"
    >
      <ListPlusIcon />
      {t('hitList.add')}
    </Button>
  )
  return (
    <SetupOwnerTag>
      <OptSelector
        ref={targetRef}
        agent={agent}
        onEditHits={() => setEditing(true)}
        onChooseAgent={() => setChoosing(true)}
      />
      {!agent && (
        <div className="flex flex-wrap items-center gap-2 pb-3">
          {phone && (
            <Button
              id={targetOptionsId}
              variant="outline"
              aria-expanded={open}
              aria-controls={open ? id : undefined}
              onClick={() => setOpen(!open)}
              className="h-11"
            >
              <SlidersHorizontalIcon />
              {t('targetOptions', { mode: t(`hitModes.${mode}`) })}
            </Button>
          )}
          {phone && addHits}
          {(!phone || open) && (
            <div
              id={id}
              className="flex basis-full flex-wrap items-center gap-2"
            >
              {!several && <HitOptions hit={hits[0]} index={0} />}
              <CritModeSelector />
              {!phone && addHits}
              {teammates && (
                <Button
                  variant="outline"
                  onClick={() => setChoosing(true)}
                  className="h-11 lg:h-9"
                >
                  <UsersIcon />
                  {t('targetAgent.open')}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
      <HitList open={editing} onClose={() => setEditing(false)} />
      <AgentTargets open={choosing} onClose={() => setChoosing(false)} />
    </SetupOwnerTag>
  )
})
