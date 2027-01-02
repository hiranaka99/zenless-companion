import type { BuildResult, Progress } from '@zenless-companion/game-opt/solver'

/** Asks for the best builds so far. Does nothing once the search ended. */
export type StopRequest = { ty: 'stop' }

export type OptimizeResponse =
  | ({ ty: 'progress' } & Progress)
  | { ty: 'result'; builds: BuildResult<string>[] }
  | { ty: 'err'; msg: string; load?: true }
