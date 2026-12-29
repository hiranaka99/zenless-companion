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
import { Button } from '@zenless-companion/zzz/kit/button'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import {
  CompactDiscCard,
  DiscEditor,
  DiscEditorSnackbarProvider,
  DiscSetCardCompact,
  DiscSwapModal,
} from '@zenless-companion/zzz/ui/disc'
import {
  gearSlotAttribute,
  useGearMoves,
} from '@zenless-companion/zzz/ui/gear-move'
import { CompactWengineCard } from '@zenless-companion/zzz/ui/wengine'
import {
  WengineEditor,
  WengineSwapModal,
} from '@zenless-companion/zzz/ui/wengine-modals'
import { PencilIcon } from 'lucide-react'
import { Suspense, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Each tile opens the swap dialog of its own slot, and the pencil on it the
 * editor of the piece. A locked inventory can only be looked at.
 *
 * The W-Engine, the set bonuses and the six discs as eight equal tiles. The
 * column count follows the section's own width (1, 2, 4 or 8, all divisors
 * of eight) so the last row is always full.
 */
export function EquippedGrid() {
  const { t } = useTranslation(['disc', 'page_wengine', 'wengineNames_gen'])
  const { equip } = useGearMoves()
  const locked = useInventoryLocked()
  const character = useCharacterContext()!
  const discs = useDiscs(character.equippedDiscs)
  const wengine = useWengine(character.equippedWengine)
  const [slot, setSlot] = useState<Slot>()
  const [edited, setEdited] = useState<Slot>()
  const open = useMemo(
    () =>
      objKeyMap(
        [...allDiscSlotKeys, 'wengine'] as const,
        (key) => () => setSlot(key)
      ),
    []
  )
  if (locked && slot) setSlot(undefined)
  if (locked && edited) setEdited(undefined)
  const close = () => setSlot(undefined)
  const closeEditor = () => setEdited(undefined)
  const editedDisc = edited && edited !== 'wengine' && discs[edited]
  return (
    <DiscEditorSnackbarProvider>
      <div className="grid grid-cols-1 gap-2 @min-[500px]:grid-cols-2 @min-[1060px]:grid-cols-4 @min-[2100px]:grid-cols-8">
        <div {...gearSlotAttribute('wengine')} className={tileStyle}>
          <CompactWengineCard
            wengine={wengine}
            onClick={locked ? undefined : open.wengine}
          />
          {wengine && !locked && (
            <EditButton
              label={t('page_wengine:card.edit', {
                name: t(`wengineNames_gen:${wengine.key}`),
                level: wengine.level,
                phase: wengine.phase,
              })}
              onClick={() => setEdited('wengine')}
            />
          )}
        </div>
        <DiscSetCardCompact discs={discs} />
        {Object.entries(discs).map(([slotKey, disc]) => (
          <div
            key={slotKey}
            {...gearSlotAttribute(slotKey)}
            className={tileStyle}
          >
            <CompactDiscCard
              disc={disc}
              slotKey={slotKey}
              hideOwner
              onClick={locked ? undefined : open[slotKey]}
            />
            {disc && !locked && (
              <EditButton
                label={t('disc:edit')}
                onClick={() => setEdited(slotKey)}
              />
            )}
          </div>
        ))}
        {editedDisc && (
          <DiscEditor
            disc={editedDisc}
            show
            onClose={closeEditor}
            cancelEdit={closeEditor}
          />
        )}
        <Suspense fallback={null}>
          {edited === 'wengine' && wengine && (
            <WengineEditor wengineId={wengine.id} onClose={closeEditor} />
          )}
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
    </DiscEditorSnackbarProvider>
  )
}

type Slot = DiscSlotKey | 'wengine'

/** Room for the pencil next to the name. */
const tileStyle = 'relative grid [&_.line-clamp-2]:pr-8'

function EditButton({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="absolute top-1 right-1 text-muted-foreground pointer-coarse:size-11"
    >
      <PencilIcon />
    </Button>
  )
}
