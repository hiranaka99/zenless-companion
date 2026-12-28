import type { DiscIds } from '@zenless-companion/zzz/db'
import { useDiscs, useWengine } from '@zenless-companion/zzz/db-ui'
import { CompactDiscCard, DiscSetCardCompact } from '../Disc'
import { CompactWengineCard } from '../Wengine'

export function EquipGrid({
  discIds,
  wengineId,
}: {
  discIds: DiscIds
  wengineId?: string
}) {
  const discs = useDiscs(discIds)
  const wengine = useWengine(wengineId)
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <CompactWengineCard wengine={wengine} />
      {/* Below the W-Engine when the discs fit beside them. */}
      <div className="lg:col-start-1 lg:row-start-2">
        <DiscSetCardCompact discs={discs} />
      </div>
      {Object.entries(discs).map(([slotKey, disc]) => (
        <CompactDiscCard key={slotKey} disc={disc} slotKey={slotKey} />
      ))}
    </div>
  )
}
