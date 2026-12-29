import { objKeyMap } from '@zenless-companion/common/util'
import {
  allDiscSlotKeys,
  type DiscSlotKey,
} from '@zenless-companion/zzz/consts'
import {
  useCharacterContext,
  useDiscs,
  useInventoryLocked,
  useWengine,
} from '@zenless-companion/zzz/db-ui'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import {
  CompactDiscCard,
  DiscSetCardCompact,
  DiscSwapModal,
} from '@zenless-companion/zzz/ui/disc'
import {
  gearSlotAttribute,
  useGearMoves,
} from '@zenless-companion/zzz/ui/gear-move'
import {
  CompactWengineCard,
  WengineSwapModal,
} from '@zenless-companion/zzz/ui/wengine'
import { Suspense, useMemo, useState } from 'react'

/**
 * Each tile opens the swap dialog of its own slot. A locked inventory can only
 * be looked at, so there a filled tile opens the agent through `onClick`.
 *
 * The W-Engine, the set bonuses and the six discs as eight equal tiles. The
 * column count follows the section's own width (1, 2, 4 or 8, all divisors
 * of eight) so the last row is always full.
 */
export function EquippedGrid({ onClick }: { onClick?: () => void }) {
  const { equip } = useGearMoves()
  const locked = useInventoryLocked()
  const character = useCharacterContext()!
  const discs = useDiscs(character.equippedDiscs)
  const wengine = useWengine(character.equippedWengine)
  const [slot, setSlot] = useState<DiscSlotKey | 'wengine'>()
  const open = useMemo(
    () =>
      objKeyMap(
        [...allDiscSlotKeys, 'wengine'] as const,
        (key) => () => setSlot(key)
      ),
    []
  )
  if (locked && slot) setSlot(undefined)
  const close = () => setSlot(undefined)
  return (
    <div className="grid grid-cols-1 gap-2 @min-[500px]:grid-cols-2 @min-[1060px]:grid-cols-4 @min-[2100px]:grid-cols-8">
      <div {...gearSlotAttribute('wengine')} className="contents">
        <CompactWengineCard
          wengine={wengine}
          onClick={locked ? wengine && onClick : open.wengine}
        />
      </div>
      <DiscSetCardCompact discs={discs} />
      {Object.entries(discs).map(([slotKey, disc]) => (
        <div key={slotKey} {...gearSlotAttribute(slotKey)} className="contents">
          <CompactDiscCard
            disc={disc}
            slotKey={slotKey}
            onClick={locked ? disc && onClick : open[slotKey]}
          />
        </div>
      ))}
      <Suspense fallback={null}>
        {slot === 'wengine' ? (
          <WengineSwapModal
            show
            wengineId={wengine?.id ?? ''}
            wengineTypeKey={getCharacterMeta(character.key).specialty}
            onClose={close}
            onChangeId={(id) => equip(character.key, 'wengine', id)}
          />
        ) : (
          slot && (
            <DiscSwapModal
              show
              slotKey={slot}
              disc={discs[slot]}
              onClose={close}
              onChangeId={(id) => equip(character.key, slot, id)}
            />
          )
        )}
      </Suspense>
    </div>
  )
}
