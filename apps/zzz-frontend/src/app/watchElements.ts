import type * as Runtime from 'react/jsx-dev-runtime'

type OnElement = (type: unknown, props: Record<string, unknown>) => void
let onElement: OnElement | undefined

/** Calls back for every element that a component creates while it renders. */
export function watchElements(callback: OnElement) {
  onElement = callback
}

/**
 * The JSX runtime that `watchElements` hears from. A spec sets it up with
 * `vi.mock('react/jsx-dev-runtime', watchedRuntime)`.
 */
export async function watchedRuntime(
  original: <T>() => Promise<T>
): Promise<typeof Runtime> {
  const runtime = await original<typeof Runtime>()
  return {
    ...runtime,
    jsxDEV: (type, props, ...rest) => {
      onElement?.(type, props as Record<string, unknown>)
      return runtime.jsxDEV(type, props, ...rest)
    },
  }
}

/** Counts how often the cards of W-Engines and Drive Disc sets render. */
export const watchGearCards = (onRender: () => void) =>
  watchElements((_, { className }) => {
    if (String(className).includes('MuiCardHeader-root')) onRender()
  })
