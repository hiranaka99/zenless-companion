import type { Tag } from '@zenless-companion/game-opt/engine'
import { TagRowIdContext } from '@zenless-companion/game-opt/sheet-ui'
import { useCharacterContext } from '@zenless-companion/zzz/db-ui'
import {
  isFormulaSheet,
  STAT_SHEET,
} from '@zenless-companion/zzz/formula/persistence'
import { type ReactNode, useId } from 'react'
import { useResolvedOptTarget } from './hooks'

// Every dimension of a catalog field shares its sheet and name. A single
// selector on the workspace matches both catalog and mechanics rows.
function getTagRowId(tag: Tag) {
  const sheet = tag.name ? tag.sheet : STAT_SHEET
  const name = tag.name || tag.q
  if (!name || !isFormulaSheet(sheet)) return undefined
  return `${sheet}:${name}`
}

/** Marks the rows of the target's hits. */
export function OptTargetTagRowSxProvider({
  children,
}: {
  children: ReactNode
}) {
  const { hits, agent } = useResolvedOptTarget()
  const key = useCharacterContext()?.key
  const id = useId()
  // Another Agent's target can be a stat that this Agent has as well.
  const rows = hits.flatMap(({ ref }) =>
    ref && agent === key
      ? `[data-target-rows="${id}"] [data-tag-row="${ref.sheet}:${ref.name}"]`
      : []
  )

  return (
    <TagRowIdContext.Provider value={getTagRowId}>
      {/* A style leaves the rows alone when the target changes. */}
      {!!rows.length && (
        <style>{`${rows.join()}{background:var(--accent);box-shadow:-8px 0 var(--accent),8px 0 var(--accent)}`}</style>
      )}
      <div data-target-rows={id}>{children}</div>
    </TagRowIdContext.Provider>
  )
}
