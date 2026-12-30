# Stage the private dependency outside the ordinary Cargo graph. Never build
# from the contents of the Fetcher working tree or a moving branch.
param([Parameter(Mandatory)][string]$Fetcher, [switch]$Installed)
$ErrorActionPreference = 'Stop'
$revision = '2f064f4da6056bf1a5469bbd5c97aca1532810d7'
$pilot = Join-Path $PSScriptRoot '../.zzz-desktop-pilot'
$kit = Join-Path $pilot $revision
New-Item -ItemType Directory -Force -Path $kit | Out-Null
$archive = Join-Path $pilot 'kit.tar'
git -C $Fetcher archive --format=tar --output=$archive $revision -- Cargo.toml crates/fetcher-service crates/live-import-contract contracts/live-import/v1/examples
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
version = "=0.2.0"

[features]
default = ["$mode"]
synthetic = ["tauri/tray-icon"]
$mode = ["synthetic"]

[[bin]]
name = "companion-$mode"
path = "../zzz-desktop/src/main.rs"
required-features = ["$mode"]
"@ | Set-Content "$pilot/Cargo.toml" -Encoding ascii
