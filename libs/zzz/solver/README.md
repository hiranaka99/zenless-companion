# zzz-solver

`createBuildSolver` is the entry for pages. `findBuilds` loads the W-Engine
sheets, runs the search in a worker and names the gear of each build.
`checkLimits` finds which stat limits rule out every build. A solver does one
thing at a time, and `cancel` ends it at any point. `config.ts` is internal,
for the solver and its tests.

Searches run in the [Rust WebAssembly engine](#rust-wasm-search), which the
browser fetches on the first Search. Tests can pass another worker as
`experimentalBackend`.

The `target` of a search is a list of frames, each a formula with a
multiplier. The score of a build is the total of these formulas, each times
its multiplier. A frame reads the conditionals of `preset0` unless it names
another preset. `hitFrames` can list frames of the target again, to get what
each adds to the builds found. They are only evaluated for those builds, after
the search.

With a `secondStat`, `findBuilds` searches twice (`secondStat.ts`). The first
search finds the best score, as always. The second one looks for the most of
the stat among the builds that reach that score, with the score as another
limit. The page sees one search, with one progress and one end. Scores count
as equal if they are within `scoreTolerance`, which only covers rounding. If
the first search already lists every build with the best score, there is no
second one. When there are fewer of them than requested, the next best builds
of the first search fill the list.

`gearCanChange` says whether any choice between the eligible gear changes the
score at all. It compares bounds, so it needs no search.

## Rules the engine keeps

The [coordinator](wasm/src/coordinator.rs) splits a Search into groups and
hands them to [workers](wasm/src/worker.rs), best bound first. Comments in the
code explain each step. These rules span several files:

- **Bounds only rule out what can't matter.** They round outward and reject
  work strictly below the cutoff or a stat limit. Equal bounds stay eligible,
  and NaN means unknown. The original formula scores every surviving build.
- **Order decides ties and rounding.** Traversal, skipping and work stealing
  may change, but additions and ties follow the original slot and inventory
  order. Which terms are combined in advance also affects rounding. Ordinary
  groups choose that from their original gear, and with rainbow or several
  W-Engines one choice covers the whole Search. If a score can be NaN, one
  traversal keeps JavaScript's insertion order.
- **Every build belongs to one group.** With rainbow and a four-piece filter,
  its first four matching slots decide which. Only slots after the fourth match
  can add a fifth or sixth piece.
- **Shared lists are read-only.** Groups and workers refer to the same gear
  lists and graphs by ID. A stolen group keeps its origin, so the new worker
  rebuilds the same arithmetic.
- **Both ends of the encoding match.** [codec.ts](src/wasm/codec.ts) follows
  the field and variant order of the Rust types. Change them together.

| Bound                                  | What it uses                                                                                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| [Interval](wasm/src/bounds.rs)         | The lowest and highest value of every stat                                                                                                  |
| [Set budget](wasm/src/budget.rs)       | Six slots hold at most three pairs, or a four and two pairs with its own                                                                    |
| [Product](wasm/src/product.rs)         | AM-GM for products, a secant for fractions and a McCormick envelope for terms of two stats, so competing main stats come from the same disc |
| [Dominance](wasm/src/dominance.rs)     | A disc that is no better than another in any way, after rounding                                                                            |
| [Equal W-Engines](wasm/src/engines.rs) | Copies share one score and get their inventory order back at the end                                                                        |

## Rust WASM Search

Install [rustup](https://rustup.rs/). The development server, production build
and Search tests share the cached `zzz-solver:build-wasm` Nx target.
Standalone Vitest runs also request this target. Before running Vite directly,
run `yarn nx run zzz-solver:build-wasm` from the repository root.
The first run installs the pinned toolchain and WASM target. Cargo uses the
crate's lockfile and SIMD flags. Restart the server after changing Rust.
The generated release module stays in the ignored crate target directory.
Browsers need WebAssembly SIMD support.

If the module can't be loaded, the Search fails and reports it to the caller.

Run these checks from the repository root.

```sh
(cd libs/zzz/solver/wasm && cargo test --locked)
node tools/scripts/check-zzz-wasm.mjs
node node_modules/vitest/vitest.mjs run --config libs/zzz/solver/vitest.config.mts
node tools/scripts/measure-startup.mjs --check
```

The solver suite checks the engine against `bruteForceTestUtils.ts`, which
scores every build one by one and shares no search code with it.

The reproducibility check compares the locked release with a second build in
a clean target directory. For a single manual build, run
`cargo build --locked --release --target wasm32-unknown-unknown` from
`libs/zzz/solver/wasm`. The [production profiler](../../../docs/zzz-performance.md#comparing-two-builds-of-search)
compares two revisions in Chrome.

The engine runs grouped, rainbow and unrestricted Searches with up to
`numWorkers` child workers. Without a four-piece filter, rainbow uses the
unrestricted product and a two-piece filter remains a formula constraint.
It supports numeric reads, constants, sums, products, min, max, sumfrac,
threshold, match, lookup and subscript. Strings and missing table entries keep
their types through comparisons, as in JavaScript. Anything else rejects the
Search.

Canceling or replacing a running Search ends the coordinator with its workers.
Stop keeps the best builds found so far. Idle workers wait a while for the next
Search. No shared memory or special hosting headers are required.

## Benchmarking whole searches (#756)

`searchBenchmark.ts` runs complete searches with the real coordinator and
up to eight workers in Node threads. Build the WASM artifact first since the
standalone benchmark does not start Vite. Run from the repository root. The
optional arguments are the number of runs, the inventory sizes, and part of a
target name such as `support`.

```sh
(cd libs/zzz/solver/wasm && cargo build --locked --release --target wasm32-unknown-unknown)
node_modules/.bin/esbuild libs/zzz/solver/searchBenchmark.ts --bundle --platform=node --format=esm --outfile=tmp/solver-search.mjs
node tmp/solver-search.mjs 2 500,1000,2000
```

The benchmark reports time through
the first progress message (`readyMs`, including preparation) and completion
(`totalMs`). The additional `limits` and `engines, rainbow` cases use
two-sided stat limits and a four-piece filter with separate W-Engine
configurations and a duplicate, respectively.

The original benchmark searches the best five 4+2 builds for Ellen with one
W-Engine, no set preferences and no stat limits. `benchmarkInventory.ts` uses
seed 42 for each inventory size. The targets are one direct hit, three direct
hits, and those three with an Attribute Anomaly and a Disorder, each with
its own count. In the mixed case, the enemy is not Stunned for one of the
three. Compare the fastest run of each case, measured on an idle computer.

### Gear for a teammate's target (#755)

The `support` cases search Soukaku's gear for Ellen's hits, once by the hits
alone and once with Energy Regen as the second stat. The conditionals of
Soukaku's buffs are on.

```sh
node tmp/solver-search.mjs 2 500,1000,2000 support
```
