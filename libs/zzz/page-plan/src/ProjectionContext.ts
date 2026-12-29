import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { createContext } from 'react'
import type { StepKey } from './planSteps'
import type { PlanView, Stock } from './usePlans'

export const ProjectionContext = createContext<{
  views: PlanView[]
  stock?: Stock
  openStep: (agent: CharacterKey, step: StepKey | 'wengine') => void
} | null>(null)
