# Private real-capture client

**Keep every build of this private.** It reads ZZZ network traffic through the Game sync service, which may put a game account at risk and expose private account data. Release builds, the website and the [synthetic pilot](synthetic.md) don't include it. [#151](https://github.com/hiranaka99/zenless-companion/issues/151) must be signed off before players can get it.

The client is the [installed pilot](installer.md) compiled with the `real` feature. The variants share one source and lockfile:

| Variant | Service | Inventory it accepts |
| --- | --- | --- |
| `fake` | In memory | `https://synthetic.invalid` |
| `installed` | Installed, synthetic Run | `https://synthetic.invalid` |
| `real` | Installed, real Run | `https://managed.invalid` |

These lease labels are never contacted. A client refuses inventory with another variant's label. The real client also refuses to start if the service wasn't built for real Runs.

## What differs from the installed pilot

- **Consent:** every start shows the account risk, the privacy exposure and the effect on linked databases. Cancel is the default.
- **Status:** wait for **Running** before logging in. If Windows refuses the capture, use standalone Fetcher. If the capture is interrupted, turn Game sync back on and log in again. Nothing restarts on its own.
- **Gaps:** updates pause and Settings says why. They resume only after a complete, verified inventory for the same account.
- **Account data:** the client asks again every three seconds, because some of it arrives after the gear. It never requests Pull history.
- **Export:** settings and results are stored apart from those of the test builds.

## Build and check

Use the [desktop prerequisites](README.md#build-and-launch) and run `yarn desktop:build` first. From the repository root:

```powershell
.\apps\zzz-desktop\prepare-synthetic.ps1 -Real
$manifest = 'apps/.zzz-desktop-real/Cargo.toml'
$target = 'apps/zzz-desktop/target'
cargo test --manifest-path $manifest --target-dir $target --locked --release --bin companion-real
cargo build --manifest-path $manifest --target-dir $target --locked --release --bin companion-real
$env:ZZZ_REAL_CLIENT = '1'
yarn playwright test -c apps/zzz-frontend/e2e/windows.config.mts real.windows.mts
```

The packaged test uses a temporary profile and always cancels the consent notice. It never contacts an installed service or the game. CI lints and tests all three variants but doesn't package them.

If dependencies change, run `cargo update` or `cargo generate-lockfile` in the staged folder and copy its `Cargo.lock` to [`game-sync.lock`](game-sync.lock).

## Build a signed kit

Commit first, then run `apps/zzz-game-sync/build-pilot.ps1 -Real`. See [private signing](../zzz-game-sync/README.md#private-signing) for the checks and the rules on trust. Pass `-Real` to `test-pilot.ps1` and `verify-pilot.ps1` as well.
