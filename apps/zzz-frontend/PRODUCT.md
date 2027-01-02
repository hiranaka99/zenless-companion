# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The owner and their friends: Zenless Zone Zero players who want to work out the best Drive Disc build for their agents using what they actually own. Other visitors can use the public deployment, but they are not the audience future work is designed for.

The usual situation is a player at a desktop browser between play sessions. They bring in their disc inventory (scanned from screenshots or imported), choose an agent, W-Engine, teammates and enemy, pick a damage target, and run the solver to see which disc combination wins and why.

## Product Purpose

Zenless Companion is a static web app that shows players their account and finds the best Drive Disc builds for Zenless Zone Zero agents. It does this with the Pando formula engine and a solver that searches the player's own disc inventory. Success means a player trusts the numbers enough to equip the result, including for agents and gear released in the latest patch. It also ships as a Windows app, built from the same frontend, with Game sync (`apps/zzz-desktop/README.md`).

It began as Zenless Optimizer, in a fork of frzyc's genshin-optimizer monorepo. It now has its own repository, hiranaka99/zenless-companion, and is deployed at https://hiranaka99.github.io/zenless-companion/.

## Positioning

What it offers that frzyc's Zenless Optimizer does not:

- **Newest patch content, modelled accurately.** New agents, W-Engines and disc sets arrive soon after a game update, with the formula sheets, stats and tests to back them. It already ships 3.4 content (Sunbringer, Robin, Kafka, Requiem Araneae, Monument of the Star, Bloodwing Nocturne, and others).
- **No ads.** Being ad-free is a firm commitment. Every ad surface has been removed (`874397aef ZO: remove all ads`), and none come back.
- **Full calculation sheets.** Players can see complete character, W-Engine and disc formula sheets, so the reasoning behind a number is visible and not hidden behind a single total.

It is independent of frzyc/genshin-optimizer: changes from there are no longer merged. A fix worth having is copied by hand.

## Operating Context

- Top-level areas: Home, Discs (inventory, Live Farming, Watchlist, Disc Review), W-Engines, Items, Bangboo, Agents, Optimize, Squads (with a damage simulation for each saved squad), Endgame, Plan, Pulls, Settings. The routes are in `apps/zzz-frontend/src/app/App.tsx`.
- Optimize gathers the agent, W-Engine and disc set sheets, teammates, enemy stats, bonus stats, Anomaly settings, damage type and the optimization target, then runs the solver.
- Discs come in through the screenshot scanner (`libs/zzz/disc-scanner`) or ZOOD import (`libs/zzz/db`). The database lives in the player's browser.
- Game content is generated from data in Hakush.in's format, downloaded from Nanoka (`libs/zzz/dm`, `libs/zzz/stats`). Images come from Enka and nanoka.cc.
- The enemies of the current Deadly Assault and Shiyu Defense change more often than the app is released. The browser reads them from static.nanoka.cc when the enemy picker opens (`libs/zzz/db-ui/src/enemy/currentPeriods.ts`). Their values come from the table that ships with the app. Without that host, the full list of enemies still works.
- The release workflow (`deploy-site.yml`) is started by hand on the release tag with a draft release. It publishes that release with the Windows app and deploys the same commit to GitHub Pages. `RELEASING.md` describes the process.

## Capabilities and Constraints

- Stack: an Nx monorepo with React, Tailwind CSS and Radix UI, built by Vite. ZZZ code lives in `libs/zzz/*` (pages, UI, kit, formula, formula-ui, db, solver). Shared pieces live in `libs/common`, `libs/game-opt` and `libs/pando`.
- A static site with no backend. All user data stays in local browser storage. Requests to other hosts, such as the one for the current enemies, contain nothing about the player.
- English is the only fully translated locale (`libs/zzz/localization/assets/locales/en`). Copy goes through react-i18next. The detected language controls sorting, dates, most numbers, and the Inventory label where translated. Lists, relative times, plurals and the numbers in Optimize results stay in English.
- Use the game's terms as players know them: Agent, W-Engine, Drive Disc (disc), disc set (2p/4p), Mindscape, Anomaly, Buildup, Aftershock, faction, specialty, rank S/A/B. `GLOSSARY-MAP.md` is the index of glossaries. It links to the ZZZ glossary (`libs/zzz/GLOSSARY.md`).
- The UI uses CSS colour tokens in `src/styles.css` and the components in `libs/zzz/kit`. See `DESIGN.md` for the design system.
- How to add new game content is in `libs/zzz/docs/adding-a-wengine.md`.

## Brand Commitments

- The name is **Zenless Companion**, never abbreviated (page title, og:site_name). It was Zenless Optimizer until December 2026. Exported files still say `Zenless Optimizer` as their `source`, because older versions and frzyc's app check it.
- frzyc and the contributors of genshin-optimizer are credited in the README and in the app.
- Release tags are `vX.Y.Z`.
- No advertising, anywhere.
- Zenless Zone Zero names, art and trademarks belong to HoYoverse. The app uses them as a fan tool and does not present itself as official.

## Evidence on Hand

- Real game data and art: `libs/zzz/stats`, `libs/zzz/assets`, `libs/zzz/dm/HakushinData`.
- There are no testimonials, usage numbers or user research. Future work must not invent any.

## Product Principles

1. **Current patch first.** If an agent or W-Engine is in the game and not in the app, that is the most important gap. A new piece of content is finished when its numbers are modelled and tested, not when it simply appears.
2. **Show the working.** A result earns trust when the player can follow it back through the sheets. Visible formulas beat a single total.
3. **The player's own inventory is the input.** Only recommend equipping gear the player owns. For farming advice, show one hypothetical disc at a time in a clearly labeled, read-only example. Keep it out of inventory, exports and equip flows.
4. **Nothing between the player and the tool.** No ads, no accounts, no upsell. The site is a free, private calculator.
5. **Built for people who already know the game.** Use the game's vocabulary as players know it, and leave out beginner explanations.
