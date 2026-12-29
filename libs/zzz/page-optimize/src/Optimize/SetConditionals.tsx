import { allDiscSetKeys, type DiscSetKey } from '@zenless-companion/zzz/consts'
import { defaultTeam } from '@zenless-companion/zzz/db'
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
} from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { memo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChangesSetupOf, isActiveFor } from './FilterControls'

// Switching one effect leaves the other cards alone.
const SetSheet = memo(DiscSheetDisplay)

/** Which set effects the search counts on, apart from which sets it allows. */
export function SetConditionals({
  eligible,
}: {
  eligible: ReadonlySet<DiscSetKey>
}) {
  const { t } = useTranslation('page_optimize')
  const character = useCharacterContext()!
  const owner = useSetupOwner()!
  const team = useTeam(owner) ?? defaultTeam(owner)
  const conditionals = useTargetSetting(owner, 'conditionals')
  const setConditionals = useSetConditionals(owner)
  const active = conditionals.filter(isActiveFor(character.key, 'disc'))
  const [showAll, setShowAll] = useState(false)
  const help = useRef<HTMLParagraphElement>(null)
  const activeSets = new Set(active.map(({ sheet }) => sheet))
  const sets = showAll
    ? allDiscSetKeys
    : allDiscSetKeys.filter((set) => eligible.has(set) || activeSets.has(set))
  return (
    <div className="flex flex-col gap-3">
      <p ref={help} tabIndex={-1} className="max-w-[75ch] outline-none">
        {t('setConditionalsHelp')}
      </p>
      <ChangesSetupOf />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          className="h-11 md:h-9"
          onClick={() => setShowAll(!showAll)}
        >
          {t(showAll ? 'showRelevantSets' : 'showAllSets')}
        </Button>
        <Button
          variant="outline"
          className="h-11 md:h-9"
          disabled={!active.length}
          onClick={() => {
            setConditionals(active.map((row) => ({ ...row, condValue: 0 })))
            help.current?.focus() // the button disables itself
          }}
        >
          {t('turnAllOff')}
        </Button>
      </div>
      {!sets.length && <p>{t('noSetConditionals')}</p>}
      <CharCalcMockCountProvider
        character={character}
        team={team}
        discSetKeys={sets}
      >
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-3 [overflow-wrap:anywhere]">
          {sets.map((set) => (
            <SetSheet key={set} setKey={set} />
          ))}
        </div>
      </CharCalcMockCountProvider>
    </div>
  )
}
