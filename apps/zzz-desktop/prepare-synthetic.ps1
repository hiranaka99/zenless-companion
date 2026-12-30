# Stage the private dependency outside the ordinary Cargo graph. Never build
# from the contents of the Fetcher working tree or a moving branch.
param([Parameter(Mandatory)][string]$Fetcher, [switch]$Installed)
$ErrorActionPreference = 'Stop'
$revision = '17e15376e8c6482ee245fa58b0535d7044c1f7e2'
$pilot = Join-Path $PSScriptRoot '../.zzz-desktop-pilot'
$kit = Join-Path $pilot $revision
New-Item -ItemType Directory -Force -Path $kit | Out-Null
$archive = Join-Path $pilot 'kit.tar'
git -C $Fetcher archive --format=tar --output=$archive $revision -- Cargo.toml crates/fetcher-service crates/fetcher-export crates/live-import-contract contracts/live-import/v1/examples
if ($LASTEXITCODE) { throw 'Pinned local Fetcher source unavailable' }
tar -xf $archive -C $kit
if ($LASTEXITCODE) { throw 'Could not extract the synthetic client' }

# Share the real host, dependencies, assets, CSP and permissions. A sibling
# manifest keeps all the relative paths in Tauri's configuration intact.
Copy-Item "$PSScriptRoot/tauri.conf.json", "$PSScriptRoot/build.rs", "$PSScriptRoot/Cargo.lock" -Destination $pilot
$manifest = Get-Content "$PSScriptRoot/Cargo.toml" -Raw
$mode = if ($Installed) { 'installed' } else { 'fake' }
@"
$manifest

[dependencies.fetcher-service]
path = "$revision/crates/fetcher-service"
version = "=0.3.0"

[dependencies.serde]
version = "1"
features = ["derive"]

[dependencies.serde_json]
version = "1"

[dependencies.tempfile]
version = "3"

[features]
default = ["$mode"]
synthetic = ["tauri/tray-icon", "windows-sys/Win32_UI_Controls_Dialogs"]
$mode = ["synthetic"]

[[bin]]
name = "companion-$mode"
path = "../zzz-desktop/src/main.rs"
required-features = ["$mode"]
"@ | Set-Content "$pilot/Cargo.toml" -Encoding ascii
