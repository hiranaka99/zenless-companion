# Releasing

[Release Companion](.github/workflows/deploy-site.yml) publishes a GitHub release with the Windows x64 app and its checksum and deploys https://hiranaka99.github.io/zenless-companion/ from the same commit. Start it on the release tag with a **draft** release. Publishing by hand bypasses the checks and leaves Pages unchanged.

## Versions and tags

- Tags are `v` plus the version, such as `v1.0.0`, `v1.0.1`, `v1.1.0`. The first release is `v1.0.0`.
- Versions up to `v1.5.0` were released from [hiranaka99/zzz-optimizer](https://github.com/hiranaka99/zzz-optimizer/releases). Their tags are here too, but their release notes are only there.
- Tags without the `v` prefix come from frzyc/genshin-optimizer. They were left out of this repo, but an older clone can still have them. Ignore them and never push them.

## Where the version lives

- `apps/zzz-frontend/package.json` `version` is the only version to bump. Write it without the `v`, such as `1.0.0`. The site shows it in the footer and uses it to load the release notes for the home page.
- Leave these alone, even though a search for the old version finds them:
  - the root `package.json` `version` (`10.40.0`), which is inherited from genshin-optimizer
  - `optimizerVersion` values in `libs/zzz/db/src/lib/liveImport/examples/*.json`, which are protocol fixtures
- There is no changelog file. The GitHub release notes are the changelog.

## Release notes

Write them for players. The home page of the site shows the notes of the running release.

## Build and checks

**Use [CI](.github/workflows/ci.yml) for the full release checks.** It runs lint, type checks, workspace and solver tests, and production builds and tests for the site and packaged Windows app. For a version-only release PR, skip the duplicate local builds and test suites.

1. Fetch `origin/master` and tags. While CI finishes on that commit, review the changes since the last release and draft the notes. Use the requested version or bump (for example, `$release 2.3.0` or `$release minor`) if supplied. Otherwise choose the version from the changes.
2. Once that commit passes CI, branch from it and bump the version. Check the diff locally. Only `version` in `apps/zzz-frontend/package.json` should change. Confirm the value matches the planned tag and that the tag is unused. Open the release PR against `master` right away.
3. While PR checks run, finish the notes and the applicable [Game sync checks](#game-sync). The automated [Windows checks](apps/zzz-desktop/README.md#verify-the-packaged-build) compare the packaged app with Chromium. For changes to native dialogs, foreground behaviour or screen capture, also run the interactive tests on an unlocked Windows desktop.
4. If `master` advanced, review the additional changes and update the PR and notes. Merge only after all applicable checks pass and branch protection requirements are met.
5. Wait for CI to pass on the **exact merged commit** before tagging it. Stop on any failed check.

## Game sync

The Windows app includes [Game sync](apps/zzz-desktop/game-sync.md), which reads game traffic as an administrator.

- **Capture changes:** if `apps/zzz-game-sync` or `apps/zzz-desktop/src/sync` changed since the last release, repeat the affected [security checks](apps/zzz-game-sync/SECURITY.md) with the new build.
- **Pinned ZZZ-Fetcher commit:** it must be on Fetcher's `main`. This prints `behind` or `identical` if it is:

  ```sh
  rev=$(grep -m1 -oE '[0-9a-f]{40}' apps/zzz-game-sync/Cargo.toml)
  gh api "repos/hiranaka99/ZZZ-Fetcher/compare/main...$rev" --jq .status
  ```

- **Game updates:** if one breaks decoding, fix and release Fetcher first. Then [move the pin](apps/zzz-game-sync/README.md#fetchers-code) and release Companion, even if the site hasn't changed.

## Publish both platforms

Push the `vX.Y.Z` tag for the verified merged commit. Create a draft with player-facing notes. Link the [Windows guide](docs/user-guide.md#companion-for-windows) and mention that the app is unsigned, needs Windows 11 x64 and includes Game sync, which is off by default and carries an account risk. With the verified commit checked out and the notes in a local file, run from the repository root.

```sh
tag="v$(node -p "require('./apps/zzz-frontend/package.json').version")"
gh release create "$tag" --verify-tag --draft --title "$tag" --notes-file release-notes.md
gh workflow run deploy-site.yml --ref "$tag"
```

When the version changes on `master`, CI builds the site and Windows app from source with the new release link. Both Windows runners compare the same executable with the same site. CI keeps these builds for 14 days.

Release Companion checks the tag against the app version and takes both artifacts from the successful `master` push run for that exact commit. It verifies their digests, attaches the executable and its SHA-256 checksum, publishes the draft and deploys the tested site. If the artifacts are missing or expired, rerun **all jobs** of that commit's original CI run. Once it passes, dispatch Release Companion again on the same tag.

Check the run with `gh run list --workflow deploy-site.yml`. Download the Windows app from the release, compare it with its `.sha256` file and open it. Check the version in the live site's footer. Pages can take a few minutes to update.

If Pages fails after publication, the download remains available. Rerun failed jobs or dispatch again on the same tag. The workflow checks the published asset's name and commit label and leaves it intact. Never move a release tag. For older web-only releases, use the workflow at their tag with its original `-f tag="$tag"` input.

## Withdraw a Windows download

The site doesn't use these files, so removing them leaves it untouched. The Windows app stops offering the version at its next update check. It finds downloads by their `-windows-x64.exe` ending, so keep that name.

```sh
tag=v1.2.3
gh release delete-asset "$tag" "Zenless-Companion-$tag-windows-x64.exe" --yes
gh release delete-asset "$tag" "Zenless-Companion-$tag-windows-x64.exe.sha256" --yes
gh release edit "$tag" --notes-file release-notes.md
```

Say in the notes that the download was withdrawn, why, and what players who have it should do. The site's home page shows these notes. Then fix it in a new version. Don't run the release workflow on this tag again: it stops because the download is missing.

## One-time repository setup

This setup is already done. It is recorded here so it can be checked or redone:

- Settings → Pages → Source is **GitHub Actions**. There is no `gh-pages` branch.
- The `github-pages` environment allows deployments from tags matching `v*`, because the release workflow runs on the tag.
