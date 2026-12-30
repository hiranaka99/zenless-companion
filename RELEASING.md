# Releasing

[Release Companion](.github/workflows/deploy-site.yml) publishes a GitHub release with a Windows x64 preview and deploys https://hiranaka99.github.io/zenless-companion/ from the same commit. Start it on the release tag with a **draft** release. Publishing by hand bypasses the checks and leaves Pages unchanged.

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

Wait for [CI](.github/workflows/ci.yml) on the release commit. Pull requests to `master` and pushes to `master` build and test the site and the packaged Windows app. [Windows checks](apps/zzz-desktop/README.md#verify-the-packaged-build) include comparisons with Chromium. Run the interactive tests on an unlocked Windows desktop when changing native dialogs, foreground behaviour or screen capture.

## Publish both platforms

Push the version commit and its `vX.Y.Z` tag first. Create a draft with player-facing notes. Mention that the unsigned Windows 11 x64 preview requires WebView2 and does not bundle Game sync. For example, with the notes in a local file, run from the repository root:

```sh
tag="v$(node -p "require('./apps/zzz-frontend/package.json').version")"
gh release create "$tag" --verify-tag --draft --title "$tag" --notes-file release-notes.md
gh workflow run deploy-site.yml --ref "$tag"
```

The workflow checks the version, tests the production site and runs the same Windows job as CI. Both builds use the tag's commit SHA. If either fails, the release stays a draft and Pages stays unchanged. After both pass, it attaches the tested executable, publishes the draft and deploys the tested site.

Check the run with `gh run list --workflow deploy-site.yml`. Verify the Windows download on the release and the version in the live site's footer. Pages can take a few minutes to update.

If Pages fails after publication, the download remains available. Rerun failed jobs or dispatch again on the same tag. The workflow checks the published asset's name and commit label and leaves it intact. Never move a release tag. For older web-only releases, use the workflow at their tag with its original `-f tag="$tag"` input.

## One-time repository setup

This setup is already done. It is recorded here so it can be checked or redone:

- Settings → Pages → Source is **GitHub Actions**. There is no `gh-pages` branch.
- The `github-pages` environment allows deployments from tags matching `v*`, because the release event runs on the tag.
