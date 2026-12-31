# Local, private Windows 11 pilot. No production key, root trust or timestamp.
param([switch]$Desktop)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if ($env:CI -or $env:GITHUB_ACTIONS) { throw 'Private signing is local only.' }
# Yarn can pass a PowerShell 7 module path to Windows PowerShell 5.1.
if ($PSVersionTable.PSEdition -eq 'Desktop') {
    $env:PSModulePath = "$PSHOME\Modules;${env:ProgramFiles}\WindowsPowerShell\Modules"
}
Import-Module Microsoft.PowerShell.Security
Set-Location -LiteralPath $PSScriptRoot

$tool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\signtool.exe" |
    Sort-Object { [version]$_.Directory.Parent.Name } -Descending | Select-Object -First 1
if (!$tool) { throw 'Install Windows SDK Signing Tools.' }

$metadata = cargo metadata --format-version 1 --no-deps --locked | ConvertFrom-Json
if ($LASTEXITCODE) { throw 'Cannot read workspace metadata.' }
$service = $metadata.packages | Where-Object name -eq 'fetcher-service'
$setup = $metadata.packages | Where-Object name -eq 'fetcher-setup'
$capture = $metadata.packages | Where-Object name -eq 'fetcher-capture'
$source = @($metadata.packages.dependencies.source | Where-Object { $_ -like 'git+*' } | Sort-Object -Unique)
if ($service.version -ne $setup.version -or $source.Count -ne 1 -or
    $source[0] -notmatch '^git\+https://github\.com/hiranaka99/ZZZ-Fetcher\?rev=([0-9a-f]{40})$') {
    throw 'Check the setup and service versions and the shared Fetcher pin.'
}
$revision = $Matches[1]

if ($Desktop) {
    & "$PSScriptRoot\..\zzz-desktop\prepare-synthetic.ps1" -Installed
    $pilot = '../.zzz-desktop-pilot/Cargo.toml'
    cargo build --manifest-path $pilot --target-dir ../zzz-desktop/target --release --bin companion-installed
    if ($LASTEXITCODE) { throw 'Desktop build failed.' }
    $client = cargo metadata --manifest-path $pilot --locked --format-version 1 --no-deps | ConvertFrom-Json
    if ($LASTEXITCODE) { throw 'Cannot read desktop client dependencies.' }
    $dependency = $client.packages.dependencies | Where-Object name -eq 'fetcher-service'
    if ($dependency.req -ne "=$($service.version)" -or
        (Resolve-Path -LiteralPath $dependency.path).Path -ne (Resolve-Path './service').Path) {
        throw 'Desktop needs the exact local service version.'
    }
}
node build-setup.mjs --services
if ($LASTEXITCODE) { throw 'Service build failed.' }
$release = Join-Path $PSScriptRoot 'target\setup\release'
$dir = (New-Item -ItemType Directory -Path "target\pilot\$([guid]::NewGuid())").FullName
$files = [ordered]@{}

function Sign-PilotCopy([string]$name, [string]$sourceDir = $release) {
    $file = Join-Path $dir $name
    Copy-Item -LiteralPath (Join-Path $sourceDir $name) -Destination $file
    $installer = $name -in 'fetcher-service-setup.exe', 'companion-installer.exe'
    if ($installer) { & "$PSScriptRoot\check-installer-loads.ps1" -Path $file }
    & $tool.FullName sign /fd SHA256 /s My /sha1 $cert.Thumbprint $file
    if ($LASTEXITCODE) { throw "Signing failed for $name." }
    if ($installer) { & "$PSScriptRoot\check-installer-loads.ps1" -Path $file }
    Confirm-PilotFile $name
}

function Confirm-PilotFile([string]$name) {
    $file = Join-Path $dir $name
    # The build machine deliberately does not trust this test certificate.
    # Require full Windows trust independently on the disposable test machine.
    $signed = Get-AuthenticodeSignature -LiteralPath $file
    if ($signed.SignerCertificate.Thumbprint -ne $cert.Thumbprint -or
        $signed.Status -in 'NotSigned','HashMismatch') { throw "Wrong signature on $name." }
    $files[$name] = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
}

$cert = New-SelfSignedCertificate -Subject 'CN=Zenless Companion Private Pilot' -Type CodeSigningCert -CertStoreLocation Cert:\CurrentUser\My -KeyExportPolicy NonExportable -KeyLength 3072 -HashAlgorithm SHA256 -NotAfter (Get-Date).AddDays(30)
try {
    $public = Join-Path $dir 'signer.cer'
    [IO.File]::WriteAllBytes($public, $cert.RawData)
    $files['signer.cer'] = (Get-FileHash -LiteralPath $public -Algorithm SHA256).Hash
    Sign-PilotCopy 'fetcher-service.exe'
    Sign-PilotCopy 'fetcher-capture.exe'
    node build-setup.mjs --pack $dir $files['fetcher-service.exe'] $files['fetcher-capture.exe']
    if ($LASTEXITCODE) { throw 'Setup build failed.' }
    Sign-PilotCopy 'fetcher-service-setup.exe'
    if ($Desktop) {
        Sign-PilotCopy 'companion-installed.exe' '../zzz-desktop/target/release'
        & "$PSScriptRoot\build-wizard.ps1" -Directory $dir -SignTool $tool.FullName -Thumbprint $cert.Thumbprint
        Confirm-PilotFile 'companion-wizard.exe'
        $env:COMPANION_WIZARD = Join-Path $dir 'companion-wizard.exe'
        $env:COMPANION_SETUP = Join-Path $dir 'fetcher-service-setup.exe'
        $env:COMPANION_WIZARD_SHA256 = $files['companion-wizard.exe']
        $env:COMPANION_SETUP_SHA256 = $files['fetcher-service-setup.exe']
        $env:COMPANION_CLIENT_VERSION = $dependency.req.Substring(1)
        $env:GAME_SYNC_SIGNER = $public
        cargo --config "build.rustflags=['-C','target-feature=+crt-static']" build --locked --release --target-dir target/setup -p fetcher-setup --bin companion-installer --features installer
        if ($LASTEXITCODE) { throw 'Installer build failed.' }
        Sign-PilotCopy 'companion-installer.exe'
    }
} finally {
    Remove-Item -LiteralPath "Cert:\CurrentUser\My\$($cert.Thumbprint)" -DeleteKey -Force
}

$manifest = Join-Path $dir 'manifest.json'
[ordered]@{
    purpose = 'private-pilot'
    syntheticOnly = $true
    version = $service.version
    desktop = [bool]$Desktop
    innoSetup = [bool]$Desktop
    captureVersion = $capture.version
    fetcherCommit = $revision
    expiresUtc = $cert.NotAfter.ToUniversalTime().ToString('o')
    sha256 = $files
} | ConvertTo-Json | Set-Content -LiteralPath $manifest -Encoding ascii
Write-Output "Private pilot: $dir"
Write-Output "Manifest SHA256: $((Get-FileHash -LiteralPath $manifest -Algorithm SHA256).Hash)"
