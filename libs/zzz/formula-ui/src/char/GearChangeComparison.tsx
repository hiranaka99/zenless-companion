import { CompareCalcContext } from '@zenless-companion/game-opt/sheet-ui'
import {
  type BuildGear,
  type ICachedCharacter,
  occupant,
  slotOf,
  type Team,
  teamCharacterKeys,
} from '@zenless-companion/zzz/db'
import {
  type GearMove,
  LastGearMoveContext,
} from '@zenless-companion/zzz/ui/gear-move'
import { type ReactNode, useContext, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { agentCalculator } from '../agentCalculator'
import { listsFormula } from '../catalogListing'
import { loadRosterSheets } from '../teamSheets'
import { useBuildInputs } from './CharCalcProvider'

/**
 * Shows what the last gear change did beside each value, for as long as the
 * player can undo it. Needs a `CharCalcProvider`.
 */
export function GearChangeComparison({
  character,
  team,
  children,
}: {
  character: ICachedCharacter
  team: Team
  children: ReactNode
}) {
  const { t } = useTranslation('page_characters')
  const move = useContext(LastGearMoveContext)
  const previous = useMemo(
    () => move && gearBefore(character, teamCharacterKeys(team), move),
    [character, team, move]
  )
  // The page had this gear on until now, so its sheets are loaded.
  const { inputs, pending } = useBuildInputs(previous, loadRosterSheets)
  const calc = useMemo(
    () => (inputs && !pending ? agentCalculator(inputs) : undefined),
    [inputs, pending]
  )
  const compare = useMemo(
    () =>
      calc
        ? {
            calc,
            name: t('gearChange.before'),
            currentName: t('gearChange.now'),
            has: (tag: Parameters<typeof listsFormula>[1]) =>
              listsFormula(calc, tag),
          }
        : null,
    [calc, t]
  )
  return (
    <CompareCalcContext.Provider value={compare}>
      {compare && (
        <p className="mb-2 text-heading text-sm">{t('gearChange.compared')}</p>
      )}
      {children}
    </CompareCalcContext.Provider>
  )
}

/** @returns undefined if the move changed anything other than this Agent's gear */
function gearBefore(
  character: ICachedCharacter,
  squad: readonly string[],
  { from, moved, displaced }: GearMove
): BuildGear | undefined {
  const { key, equippedDiscs, equippedWengine } = character
  const received = moved.location === key
  if (!received && from !== key) return undefined
  // A teammate's own gear also counts for these values.
  const other = received ? from : moved.location
  if (other && squad.includes(other)) return undefined
  const slot = slotOf(moved)
  const [before, after] = received ? [displaced, moved] : [moved, displaced]
  if ((occupant(character, slot) || undefined) !== after?.id) return undefined
  return slot === 'wengine'
    ? { wengineId: before?.id, discIds: equippedDiscs }
    : {
        wengineId: equippedWengine,
        discIds: { ...equippedDiscs, [slot]: before?.id },
      }
}
