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

# Share the real host, dependencies and assets. A sibling
# manifest keeps all the relative paths in Tauri's configuration intact.
Copy-Item "$PSScriptRoot/build.rs", "$PSScriptRoot/Cargo.lock" -Destination $pilot
$config = Get-Content "$PSScriptRoot/tauri.conf.json" -Raw | ConvertFrom-Json
$config.app.security.capabilities[0].permissions = @(
    'allow-inventory-source',
    'allow-subscribe-inventory', 'allow-next-inventory', 'allow-unsubscribe-inventory'
)
# Keep the ordinary host's exact loopback endpoint for standalone Fetcher.
$config.app.security.csp.'connect-src' += ' https://ipc.localhost'
$config | ConvertTo-Json -Depth 20 | Set-Content "$pilot/tauri.conf.json" -Encoding ascii
$manifest = Get-Content "$PSScriptRoot/Cargo.toml" -Raw
$mode = if ($Installed) { 'installed' } else { 'fake' }
@"
$manifest
futures-channel = "0.3"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
socket2 = "0.6"
tempfile = "3"

[dependencies.fetcher-service]
path = "$revision/crates/fetcher-service"
version = "=0.3.0"

[features]
default = ["$mode"]
synthetic = ["tauri/tray-icon", "windows-sys/Win32_UI_Controls_Dialogs", "windows-sys/Win32_Storage_FileSystem"]
$mode = ["synthetic"]

[[bin]]
name = "companion-$mode"
path = "../zzz-desktop/src/main.rs"
required-features = ["$mode"]
"@ | Set-Content "$pilot/Cargo.toml" -Encoding ascii
