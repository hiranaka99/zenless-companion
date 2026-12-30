import { lazy } from 'react'

export * from './CompactDiscCard'
export * from './DiscCard'
export * from './DiscEditor'
export * from './DiscFilterDisplay'
export * from './DiscInventory'
export * from './DiscRowCard'
export * from './DiscSetCardCompact'
export * from './DiscStat'
export * from './DiscTrans'
export { discMainValue, discStatName, discSubstats } from './discStats'
export * from './upgradeOdds'
export * from './useDiscMove'

export const DiscSwapModal = lazy(() =>
  import('./DiscSwapModal.js').then(({ DiscSwapModal }) => ({
    default: DiscSwapModal,
  }))
)
