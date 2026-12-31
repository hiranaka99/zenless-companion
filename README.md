# Zenless Companion

**[Open Zenless Companion](https://hiranaka99.github.io/zenless-companion/)** · [Companion for Windows](docs/user-guide.md#companion-for-windows) · [User guide](docs/user-guide.md) · [Release notes](https://github.com/hiranaka99/zenless-companion/releases) · [Run locally](#run-locally)

Zenless Companion is a free, ad-free build optimizer and planner for [Zenless Zone Zero](https://zenless.hoyoverse.com/). Find better builds with the Drive Discs and W-Engines you already own, decide what to farm next, and estimate your odds of pulling an Agent and their W-Engine.

![Home page showing today’s farming plan, available pulls, Battery Charge, and the Agent roster](docs/screenshots/home.webp)

*All screenshots use a [fictional account](tools/scripts/sample-account.mjs).*

## Get started

To explore before adding any Agents, [open Home](https://hiranaka99.github.io/zenless-companion/) and choose **Try demo account**. You can run a search with sample gear. Demo changes are temporary and stay separate from your inventory.

On **Home**, choose **Import your account** to load a Zenless Companion backup or a JSON export from [ZZZ-Fetcher for Windows](https://github.com/hiranaka99/ZZZ-Fetcher#export-your-inventory). You can also choose **Add Agents manually** and enter gear as you go. To add a Drive Disc, [paste a screenshot](docs/user-guide.md#scan-a-disc) into the disc editor and check the stats before saving.

Your inventory, plans, and saved builds stay in this browser. Use **Settings → Download** before clearing site data or switching browsers. Restore the backup with **Settings → Upload**.

## Find a better build

1. Open **Optimize** and choose an Agent. Pick the attack or combination of hits you want to improve.
2. Set the squad and enemy. Under **Gear filters**, choose which sets to try and whose gear to leave untouched.
3. Select **Optimize**. The **vs equipped** column shows how much you gain over your current build. **Swaps** tells you how many pieces you need to change.

![Optimize showing ranked builds, the change from equipped gear, and the number of swaps for each result](docs/screenshots/optimize.webp)

In this search, **Build 3** comes close to the top result and saves a swap. Open a row to inspect the gear, compare stats, or save the build. If you still fall short of your goal, choose **Track in Plan** to [look for upgrades](docs/user-guide.md#track-a-target).

## Plan your next upgrades

| [Agents](docs/user-guide.md#agents) | [Plan](docs/user-guide.md#level-up-goals-and-farming) |
| --- | --- |
| [![Agent roster with filters and equipped gear](docs/screenshots/agents.webp)](docs/screenshots/agents.webp) | [![Skill goals, missing materials, and estimated Battery Charge recovery time for two Agents](docs/screenshots/plan.webp)](docs/screenshots/plan.webp) |
| Find missing gear and protect the builds you want to keep. | Set level and skill goals. Plan allocates shared materials from the top of your list down. |

- Save teams in **[Squads](docs/user-guide.md#squads-and-endgame)**. In **Endgame**, check which suggested teams you can field and where two fights need the same Agent.
- Use **[Pulls](docs/user-guide.md#pulls)** to estimate your chances of getting both an Agent and a W-Engine from one budget. It tracks pity and guarantees separately for each channel.

## Live Import

To keep your inventory up to date while you play, enable **Live Import** in [Settings](https://hiranaka99.github.io/zenless-companion/#/settings) and in [ZZZ-Fetcher](https://github.com/hiranaka99/ZZZ-Fetcher#live-import-optional) on the same PC. Start capture before logging in to the game, then check the account and database slot in Settings.

**Back up, link and mirror** saves a local backup before the first sync. Each sync then removes local gear missing from the game. To keep unmatched gear, turn off **Mirror game gear** before linking. See the [Live Import guide](docs/live-import.md) for manual matching, switching tabs, and backup recovery.

[Companion for Windows](docs/user-guide.md#companion-for-windows) can read your inventory without a separate Fetcher.

## Run locally

Use [Node.js 26](.nvmrc), [Yarn](https://yarnpkg.com/getting-started/install), and [rustup](https://rustup.rs/). The first run builds the [Rust WebAssembly search engine](libs/zzz/solver/README.md#rust-wasm-search). To use the TypeScript search engine without Rust, set `ZZZ_WASM=0` before starting the server.

```sh
git clone https://github.com/hiranaka99/zenless-companion.git
cd zenless-companion
yarn install --immutable
yarn frontend
```

Open [localhost:4200](http://localhost:4200). The development server, [local preview](http://localhost:4300), and public site each have separate browser storage and account links.

### Working in the repository

The [React frontend](apps/zzz-frontend/) lives in an Nx workspace. The [ZZZ libraries](libs/zzz/) contain the pages, [database](libs/zzz/db/), [import schemas](libs/zzz/schema/), and [build search](libs/zzz/solver/). The [game formulas](libs/zzz/formula/) use [generated stats](libs/zzz/stats/), the [Pando calculation engine](libs/pando/engine/), and [shared optimizer libraries](libs/game-opt/).

| Task | Command |
| --- | --- |
| Explore project dependencies | `yarn nx graph` |
| Run frontend tests | `yarn nx test zzz-frontend` |
| Type-check the frontend | `yarn nx run zzz-frontend:typecheck` |
| Type-check the workspace | `yarn nx run-many -t typecheck` |
| Build and [test the site in a browser](apps/zzz-frontend/README.md#testing-the-built-site) | `yarn nx e2e zzz-frontend` |
| Build [Companion for Windows](apps/zzz-desktop/README.md) | `yarn desktop:build` |

<details>
<summary>How type checking works</summary>

The [Nx plugin](plugin/typecheck/) checks each `tsconfig.*.json` next to a project's `project.json` in sequence. CI also runs `node tools/scripts/check-typecheck-coverage.mjs` to catch tracked TypeScript files outside those configs. Both checks skip declaration files.

The type checks use TypeScript 7 (`@typescript/native`, exposed as `tsc`). Nx and the build use the TypeScript 6 JavaScript API (`typescript`, exposed as `tsc6`). [Nx](nx.json) passes `--checkers 1` to limit each compiler to one checker and `--incremental` to save progress in `dist/out-tsc`. Delete that directory for a fresh check. Keep it out of Nx outputs because worktrees share the Nx cache.

Each library checks imported source with its own compiler settings. Enable options such as `exactOptionalPropertyTypes` across the workspace in [tsconfig.base.json](tsconfig.base.json).

</details>

The release workflow tests both platforms, publishes the Windows app on GitHub and deploys the site. See [Releasing](RELEASING.md) for the checks and deployment steps.

## Credits

Zenless Companion began as **Zenless Optimizer**, a fork of [Genshin Optimizer](https://github.com/frzyc/genshin-optimizer). [frzyc](https://github.com/frzyc) and [the original contributors](https://github.com/frzyc/genshin-optimizer/graphs/contributors) built Pando, the solver, and the first Zenless Optimizer. Their commits remain in this repository. Both projects use the [MIT License](LICENSE).

Zenless Zone Zero and its names, art, and trademarks belong to HoYoverse. Zenless Companion is an independent fan project and is not affiliated with or endorsed by HoYoverse.
