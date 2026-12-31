# Negative checks on the untrusted build host. Never elevate or run a modified file.
param(
    [Parameter(Mandatory)][string]$Directory,
    [Parameter(Mandatory)][string]$ManifestSha256,
    [switch]$Real
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$verify = Join-Path $PSScriptRoot 'verify-pilot.ps1'
function Assert-Refused([string]$folder, [string]$digest, [string]$reason, [bool]$variant = $Real) {
    try { & $verify -Directory $folder -ManifestSha256 $digest -Real:$variant }
    catch {
        if ($_.Exception.Message -notlike "$reason*") { throw }
        return
    }
    throw "Accepted an invalid package: $reason"
}

Assert-Refused $Directory $ManifestSha256 'Untrusted Game sync signature'
Assert-Refused $Directory ('0' * 64) 'Wrong Game sync manifest'
Assert-Refused $Directory $ManifestSha256 'Wrong Game sync variant' (!$Real)
$temp = Join-Path ([IO.Path]::GetTempPath()) "pilot-$([guid]::NewGuid())"
$names = 'signer.cer','fetcher-service.exe','fetcher-capture.exe','fetcher-service-setup.exe'
$manifest = Get-Content -LiteralPath (Join-Path $Directory 'manifest.json') -Raw | ConvertFrom-Json
if ($manifest.PSObject.Properties['desktop'] -and $manifest.desktop) {
    $names += 'companion-installed.exe', 'companion-installer.exe'
    if ($manifest.PSObject.Properties['innoSetup'] -and $manifest.innoSetup) {
        $names += 'companion-wizard.exe'
    }
}
New-Item -ItemType Directory -Path $temp | Out-Null
try {
    foreach ($name in $names + 'manifest.json') {
        Copy-Item -LiteralPath (Join-Path $Directory $name) -Destination $temp
    }
    foreach ($name in $names) {
        $path = Join-Path $temp $name
        [IO.File]::AppendAllText($path, 'changed')
        Assert-Refused $temp $ManifestSha256 "Unexpected contents of $name."
        Copy-Item -LiteralPath (Join-Path $Directory $name) -Destination $path -Force
    }
} finally {
    foreach ($name in $names + 'manifest.json') {
        Remove-Item -LiteralPath (Join-Path $temp $name) -ErrorAction SilentlyContinue
    }
    [IO.Directory]::Delete($temp)
}
Write-Output 'Refused untrusted publisher, wrong manifest, wrong variant and all modified files.'
