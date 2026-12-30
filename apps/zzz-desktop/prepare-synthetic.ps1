# Both synthetic modes use the same local client as the signed machine package.
# Retain -Fetcher for callers of the legacy staging script.
param([string]$Fetcher, [switch]$Installed)
$ErrorActionPreference = 'Stop'
$pilot = Join-Path $PSScriptRoot '../.zzz-desktop-pilot'
New-Item -ItemType Directory -Force -Path $pilot | Out-Null

# Share the real host, dependencies and assets. A sibling
# manifest keeps all the relative paths in Tauri's configuration intact.
Copy-Item "$PSScriptRoot/build.rs", "$PSScriptRoot/Cargo.lock" -Destination $pilot
$config = Get-Content "$PSScriptRoot/tauri.conf.json" -Raw | ConvertFrom-Json
$config.app.security.capabilities[0].permissions = @(
    'allow-inventory-source',
    'allow-subscribe-inventory', 'allow-next-inventory', 'allow-unsubscribe-inventory'
)
if ($Installed) {
    $config.app.security.capabilities[0].permissions += 'allow-game-sync'
}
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
path = "../zzz-game-sync/service"
version = "=0.5.0"

[features]
default = ["$mode"]
synthetic = ["tauri/tray-icon", "windows-sys/Win32_UI_Controls_Dialogs", "windows-sys/Win32_Storage_FileSystem"]
$mode = ["synthetic"]

[[bin]]
name = "companion-$mode"
path = "../zzz-desktop/src/main.rs"
required-features = ["$mode"]
"@ | Set-Content "$pilot/Cargo.toml" -Encoding ascii
