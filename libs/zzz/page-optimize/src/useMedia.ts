import { useMedia } from '@zenless-companion/common/react-util'

/** Room for the settings next to the results. The same as `lg` in classes. */
export const useWide = () => useMedia('(min-width: 1024px)')
/** The same as without `sm` in classes. */
export const usePhone = () => useMedia('(max-width: 639.95px)')
