import { shouldShowDevComponents } from '@zenless-companion/common/util'
import type { Tag } from '@zenless-companion/game-opt/engine'
import type { BaseRead } from '@zenless-companion/pando/engine'
import { createContext, useContext } from 'react'
import { TagContext } from './TagContext'

export type DebugReadTarget = {
  read: BaseRead
  tag: Tag
}

export const SetDebugTargetContext = createContext<
  ((target: DebugReadTarget) => void) | undefined
>(undefined)

/**
 * Open the debug modal for a read. tag defaults to local `TagContext`.
 * Undefined where there is no debug modal to open.
 */
export function useSetDebugTarget():
  | ((read: BaseRead, tag?: Tag) => void)
  | undefined {
  const setTarget = useContext(SetDebugTargetContext)
  const contextTag = useContext(TagContext)
  if (!shouldShowDevComponents || !setTarget) return undefined
  return (read, tag = contextTag) => setTarget({ read, tag })
}
