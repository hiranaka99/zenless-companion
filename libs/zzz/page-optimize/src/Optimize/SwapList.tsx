import { useDataManagerValues } from '@zenless-companion/common/database-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  type BuildEquipPlan,
  buildSwaps,
  type Team,
} from '@zenless-companion/zzz/db'
import { useDatabaseContext, useLiveImport } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { CheckIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { focusSelectedTab } from '../optimizeSections'
import { EquipReview, type PreviousSearch, SwapRows } from './EquipReview'
import { Notice } from './Notice'
import { TargetChanges } from './TargetChanges'

export type SwapListProps = {
  /** From when the player opened the list. */
  plan: BuildEquipPlan
  /** The build within a sentence, such as "build 1" or its saved name. */
  name: string
  previous?: PreviousSearch
  /** Whose target the page used then, if not the Agent's own. */
  targetAgent?: CharacterKey
  savedTeam?: Team
}

/**
 * The swaps of a build for the player to make in the game, ticked off from the
 * gear that Live Import reports. It writes nothing.
 */
export function SwapList({
  plan,
  name,
  previous,
  targetAgent,
  savedTeam,
  gameIds,
  onClose,
}: SwapListProps & {
  /** Of the plan's pieces, from when the player opened the list. */
  gameIds: (string | undefined)[]
  onClose: () => void
}) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  const { database } = useDatabaseContext()
  const close = useRef<HTMLButtonElement>(null)
  const { status } = useLiveImport()
  useDataManagerValues(database.discs)
  useDataManagerValues(database.wengines)
  const { swaps, empty } = buildSwaps(database, plan, gameIds)
  const count = (state: (typeof swaps)[number]['state']) =>
    swaps.filter((swap) => swap.state === state).length
  const done = count('done')
  const gone = count('gone')
  const finished = done === swaps.length
  const agent = t(`charNames_gen:${plan.agent}`)
  // A sync can take away the button that opened the list. If it is still there,
  // the dialog focuses it after this.
  useEffect(() => focusSelectedTab, [])
  return (
    <EquipReview
      title={t('swapsTitle', { name, agent })}
      onClose={onClose}
      first={close}
      actions={
        <>
          <p role="status" className="flex min-w-0 flex-1 items-start gap-2">
            {finished ? (
              <>
                <CheckIcon className="mt-0.5 size-5 shrink-0 text-positive" />
                {t('equipSuccess', { name, agent })}
              </>
            ) : (
              <span>
                <Trans
                  t={t}
                  i18nKey="swapsProgress"
                  count={swaps.length}
                  values={{ done }}
                />
                {!!gone && (
                  <>
                    {' '}
                    <Trans t={t} i18nKey="swapsGone" count={gone} />
                  </>
                )}
              </span>
            )}
          </p>
          <Button
            ref={close}
            variant="outline"
            className="h-11 md:h-10"
            onClick={onClose}
          >
            {t('closeSwaps')}
          </Button>
        </>
      }
    >
      {/* Always there, so that a new message is announced. Empty, it takes no gap. */}
      <div role="status" className="empty:-mb-5">
        {status !== 'live' && (
          <Notice role="presentation">
            {t(status === 'standby' ? 'swapsOtherTab' : 'swapsPaused')}
          </Notice>
        )}
      </div>
      {previous && (
        <p className="[overflow-wrap:anywhere]">
          {t('swapsPrevious', { search: previous })}
        </p>
      )}
      {!finished && <p>{t('swapsHelp')}</p>}
      <TargetChanges
        plan={plan}
        targetAgent={targetAgent}
        savedTeam={savedTeam}
      />
      <SwapRows
        agent={plan.agent}
        kept={plan.kept}
        empty={empty}
        slots={swaps}
        finished={finished}
      />
    </EquipReview>
  )
}
