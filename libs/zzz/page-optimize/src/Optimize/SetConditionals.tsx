import { useStableValue } from '@zenless-companion/common/react-util'
import { allDiscSetKeys, type DiscSetKey } from '@zenless-companion/zzz/consts'
import { defaultTeam, type ICachedWengine } from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useTargetSetting,
  useTeam,
} from '@zenless-companion/zzz/db-ui'
import {
  CharCalcMockCountProvider,
  DiscSheetDisplay,
  useSetConditionals,
  useSetupOwner,
  WengineSheetDisplay,
} from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { memo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChangesSetupOf, isActiveFor } from './FilterControls'

// Switching one effect leaves the other cards alone.
const SetSheet = memo(DiscSheetDisplay)

/**
 * Which set effects the search counts on, apart from which sets it allows, and
 * those of the W-Engine that the Agent wears.
 */
export function SetConditionals({
  eligible,
  wengine,
}: {
  /** Listed first, in this order. */
  eligible: ReadonlySet<DiscSetKey>
  wengine?: ICachedWengine
}) {
  const { t } = useTranslation('page_optimize')
  const character = useCharacterContext()!
  const owner = useSetupOwner()!
  const team = useTeam(owner) ?? defaultTeam(owner)
  const conditionals = useTargetSetting(owner, 'conditionals')
  const setConditionals = useSetConditionals(owner)
  const active = conditionals.filter(isActiveFor(character.key, 'disc'))
  const shown = [
    ...active,
    ...conditionals.filter(
      (row) =>
        row.sheet === wengine?.key && isActiveFor(character.key, 'wengine')(row)
    ),
  ]
  const [showAll, setShowAll] = useState(false)
  const toggleSets = useRef<HTMLButtonElement>(null)
  const activeSets = new Set(active.map(({ sheet }) => sheet))
  const sets = useStableValue([
    ...new Set([
      ...eligible,
      ...allDiscSetKeys.filter((set) => showAll || activeSets.has(set)),
    ]),
  ])
  return (
    <div className="flex flex-col gap-3">
      <ChangesSetupOf />
      <div className="flex flex-wrap gap-2">
        <Button
          ref={toggleSets}
          variant="outline"
          className="h-11 md:h-9"
          onClick={() => setShowAll(!showAll)}
        >
          {t(showAll ? 'showRelevantSets' : 'showAllSets')}
        </Button>
        <Button
          variant="outline"
          className="h-11 md:h-9"
          disabled={!shown.length}
          onClick={() => {
            setConditionals(shown.map((row) => ({ ...row, condValue: 0 })))
            toggleSets.current?.focus() // the button disables itself
          }}
        >
          {t('turnAllOff')}
        </Button>
      </div>
      {!sets.length && <p>{t('noSetConditionals')}</p>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] items-start gap-3 [overflow-wrap:anywhere]">
        {wengine && <WengineSheetDisplay wengine={wengine} />}
        <CharCalcMockCountProvider
          character={character}
          team={team}
          discSetKeys={sets}
        >
          {sets.map((set) => (
            <SetSheet key={set} setKey={set} />
          ))}
        </CharCalcMockCountProvider>
      </div>
    </div>
  )
}
