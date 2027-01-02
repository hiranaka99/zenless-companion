export type BuildResult<ID> = { value: number; ids: ID[] }

/** Eligible IDs in candidate slot order. Groups may share slot lists. */
export type CandidateGroup<ID> = readonly (readonly ID[])[] & {
  /** Two off-slots whose set IDs must differ. */
  different?: [number, number]
}

export interface Progress {
  computed: number // # of builds computed
  failed: number // # of (computed) builds that fail some constraints
  skipped: number // # of builds not computed e.g. via pruning
  remaining: number // # of uncomputed and unskipped builds
  total: number // # of total builds
  best?: number // value of the best build so far
}
