# Zenless Companion

Zenless Companion is a free, ad-free companion website for [Zenless Zone Zero](https://zenless.hoyoverse.com/). It keeps your Agents, W-Engines and Drive Discs in your browser and finds the best Drive Disc builds from the discs you own.

Use it at **https://hiranaka99.github.io/zenless-companion/**. The site always runs the latest [release](https://github.com/hiranaka99/zenless-companion/releases).

[Read the user guide](docs/user-guide.md) for account setup, build comparisons, Plan estimates and pull odds.

Zenless Companion began as a fork of [frzyc/genshin-optimizer](https://github.com/frzyc/genshin-optimizer) and was called Zenless Optimizer until December 2026. It is now developed on its own. See [Credits](#credits).

## Code structure

The project is an Nx monorepo.
Applications are in [/apps](/apps/), and their dependencies are in [/libs](/libs/).

For a more interactive and detailed view of the project, run `nx graph`.

### Application

[`zzz-frontend`](/apps/zzz-frontend/) - Zenless Companion frontend - static website built with React, Tailwind CSS, Radix UI and the Pando calculation engine.

### Notable Libs

[pando](/libs/pando/engine/) - The Optimizer calculation engine.

[game-opt](/libs/game-opt/) - Game-agnostic optimizer pieces (engine, formula UI, sheet UI, solver).

[zzz-formula](/libs/zzz/formula/) - The Zenless implementation of Pando.

[zzz-stats](/libs/zzz/stats/) - Zenless numbers and values, generated from the [HakushinData](/libs/zzz/dm/) submodule.

[zzz-schema](/libs/zzz/schema/) - The shape of saved Zenless data, including the Zenless Open Object Description (ZOOD), the import format for ZZZ scanners.

## Basic Setup

Install `yarn` ([link](https://yarnpkg.com/getting-started/install)).

Run `yarn` to install dependencies.

Install [rustup](https://rustup.rs/) for the default Rust WebAssembly search.
Nx builds and caches the pinned release module for the frontend and Search tests.
For a TypeScript-only build without Rust, set `ZZZ_WASM=0`.
See [Search setup](libs/zzz/solver/README.md#rust-wasm-search).

## Development server

Run `yarn run nx serve zzz-frontend` (or `yarn frontend`) for a dev server. Navigate to [http://localhost:4200](http://localhost:4200). The app will automatically reload if you change any of the source files.

## Live Import

Live Import is off by default. It works on [the hosted optimizer](https://hiranaka99.github.io/zenless-companion/#/settings), [the development site](http://localhost:4200/#/settings) and [the local preview](http://localhost:4300/#/settings). Each site stores its own settings, account links and databases.

1. In **Settings**, switch to the database you want to update and enable **Live Import**.
2. On the same PC, enable **Live Import** in [ZZZ-Fetcher](https://github.com/hiranaka99/ZZZ-Fetcher#live-import-optional), start capture and log in to the game. You can also open the optimizer after capture starts.
3. Check the account and destination, then choose **Back up, link and mirror** to match gear automatically. This saves a [restorable backup](docs/live-import.md#restore-the-pre-sync-backup) before removing gear missing from the game. Turn off **Mirror game gear** to keep unmatched items, or choose **Review inventory** for manual matching.
4. Future updates apply automatically while the linked slot is active. Use **Unlink** before moving an account to a different slot. Unlinking keeps your inventory and builds.

Only one tab can import across all sites. Close the active tab to hand over to another tab. The optimizer requests a fresh inventory on reconnect. If Fetcher reports **Out of date**, log in to the game again. Turn off Live Import to equip a planned build or use **Settings → Upload** for a JSON file.

See the [multi-tab browser test](docs/live-import.md) for a repeatable local check.

## Type checking

Run `yarn run nx run-many -t typecheck`, or `yarn run nx run <project>:typecheck` for one project.

`plugin/typecheck` gives every project a `typecheck` target that checks each `tsconfig.*.json` next to its `project.json`: source in `tsconfig.lib.json`, tests in `tsconfig.spec.json`. CI also runs `node tools/scripts/check-typecheck-coverage.mjs`, which fails for TypeScript files that no target covers. Neither checks `.d.ts` files, because `skipLibCheck` skips those too.

Libraries check the source of the libraries they import with their own settings. Don't turn on `exactOptionalPropertyTypes` in one library: it fails on the others' code. Turn it on for all of them in `tsconfig.base.json`.

Two versions of TypeScript are installed side by side:

- `@typescript/native` is TypeScript 7. It provides the `tsc` command, which only the `typecheck` targets use.
- `typescript` is TypeScript 6 (`tsc6`). Nx, its plugins and the builds use its JavaScript API. TypeScript 7 has a different one that Nx does not support yet.

`nx.json` passes these options to every `typecheck` target.

- `--incremental` saves what was checked in `dist/out-tsc`, one file per tsconfig. Delete that folder to check from scratch. Don't declare it as an Nx output, because worktrees share the Nx cache.
- `--checkers 1` runs one checker per compiler. Nx runs three projects in parallel by default. Each project checks its library and tests in sequence so they don't both load the same dependencies at once. TypeScript 6 rejects this flag, so the check fails if `tsc` points to the wrong version.

## Releasing

Publishing a GitHub release deploys it to the site. See [RELEASING.md](RELEASING.md).

## Understand this workspace

Run `yarn run nx graph` to see a diagram of the dependencies of the projects.

## Credits

✨ Built on [Genshin Optimizer](https://github.com/frzyc/genshin-optimizer) by [frzyc](https://github.com/frzyc) and [its contributors](https://github.com/frzyc/genshin-optimizer/graphs/contributors). The Pando calculation engine, the solver and the first Zenless Optimizer are their work, and their commits are part of this repository's history. Both projects use the [MIT License](LICENSE).

✨ Zenless Zone Zero and its names, art and trademarks belong to HoYoverse. Zenless Companion is a fan project and is not affiliated with or endorsed by HoYoverse.

✨ This workspace has been generated by [Nx, a Smart, fast and extensible build system.](https://nx.dev)
