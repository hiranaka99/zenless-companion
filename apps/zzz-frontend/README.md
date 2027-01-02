# zzz-frontend

Frontend code for static Zenless Companion.

Development, production builds and frontend tests use the [Rust search
engine](../../libs/zzz/solver/README.md#rust-wasm-search). Install rustup
before starting Vite.

## Dev Server

Run `nx serve zzz-frontend`

## Preview

To preview the production build locally, run `nx build zzz-frontend` and then `nx preview zzz-frontend`

## Testing the built site

Run `nx e2e zzz-frontend`. It makes a production build, downloads the browser the first time and opens the site in it, under the path of the live site. To use the build in `dist/apps/zzz-frontend` as it is, add `--excludeTaskDependencies`.

The navigation test opens every page by its address and from the header and verifies its title. It checks that the first search loads the WASM module on demand and finds a build. It also covers an unknown address, the app icons, the start address and the shared link.

Other tests restore a downloaded backup, use the keyboard in long inventories, scan example screenshots and check OCR worker shutdown. The Live Import test uses two loopback origins with empty databases and simulated WebSockets. The capture test uses a canvas stream. Neither needs a running Fetcher or access to the desktop.

To run one test against an existing production build, name its file: `yarn playwright test -c apps/zzz-frontend/e2e/playwright.config.mts live-import.spec.mts`. The unit tests of this app run from `apps/zzz-frontend`, for example:

- Pending dialogs, confirmations and backups of Live Import: `node ../../node_modules/vitest/vitest.mjs run liveImport.spec.tsx databases.spec.ts optimizeEquip.spec.tsx`
- Drops and marks during farming: `node ../../node_modules/vitest/vitest.mjs run discReviewLive.spec.tsx discDecisions.spec.tsx discFarming.spec.tsx`

The shared site fixture fails on missing files, failed requests, uncaught errors and console errors. The output names the page and the problem, and `dist/e2e` has a screenshot. CI runs it on every pull request, and [releases](../../RELEASING.md#publish-both-platforms) are only deployed if it passes.

The tests are in `e2e`.

- `site.mts` lists the pages, with the name in the browser tab and something that only each page shows. Change it when a page is added, or when the text it looks for changes.
- `seed.mts` holds the saved data. It stays at its database version, and the app migrates it.
- Requests to other hosts never leave the browser. The test answers them.

## Adding new assets

Configure the call to `viteStaticCopy` in `vite.config.mts` to copy library assets to the `assets` folder.

You can then reference them without any leading path, e.g. `notification.mp3`.
