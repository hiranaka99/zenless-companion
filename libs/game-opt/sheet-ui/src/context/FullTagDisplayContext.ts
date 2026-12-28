import type { Tag } from '@zenless-companion/game-opt/engine'
import type { ReactNode } from 'react'
import { createContext } from 'react'
export type FullTagDisplayComponent = (_props: { tag: Tag }) => ReactNode
export const FullTagDisplayContext = createContext<FullTagDisplayComponent>(
  () => undefined
)
