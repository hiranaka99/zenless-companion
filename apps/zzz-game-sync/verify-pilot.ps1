# Run from a trusted checkout, against a read-only or administrator-only
# directory. The expected digest must come from the trusted build output.
param(
    [Parameter(Mandatory)][string]$Directory,
    [Parameter(Mandatory)][ValidatePattern('^[0-9A-Fa-f]{64}$')][string]$ManifestSha256,
    # Required for a kit that captures game traffic, and refused for others.
    [switch]$Real
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$path = Join-Path $Directory 'manifest.json'
if ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $ManifestSha256) {
    throw 'Wrong Game sync manifest.'
}
$manifest = Get-Content -LiteralPath $path -Raw | ConvertFrom-Json
if ($manifest.purpose -ne 'private-pilot') { throw 'Expected a private pilot.' }
if ($manifest.syntheticOnly -eq [bool]$Real) {
    throw "Wrong Game sync variant. syntheticOnly is $($manifest.syntheticOnly)."
}
$programs = 'fetcher-service.exe', 'fetcher-capture.exe', 'fetcher-service-setup.exe'
if ($manifest.PSObject.Properties['desktop'] -and $manifest.desktop) {
    $programs += 'companion-installed.exe', 'companion-installer.exe'
    if ($manifest.PSObject.Properties['innoSetup'] -and $manifest.innoSetup) {
        $programs += 'companion-wizard.exe'
    }
}
foreach ($name in @('signer.cer') + $programs) {
    $file = Join-Path $Directory $name
    if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $manifest.sha256.$name) {
        throw "Unexpected contents of $name."
    }
}

# Never install a certificate or launch setup here. Require explicit guest trust.
$signer = [Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path -LiteralPath (Join-Path $Directory 'signer.cer')).Path))
foreach ($name in $programs) {
    $signature = Get-AuthenticodeSignature -LiteralPath (Join-Path $Directory $name)
    if ($signature.Status -ne 'Valid' -or $signature.SignatureType -ne 'Authenticode' -or
        [Convert]::ToBase64String($signature.SignerCertificate.RawData) -cne $signer) {
        throw "Untrusted Game sync signature or wrong publisher on $name."
    }
}
Write-Output "Verified private Game sync $($manifest.version) and both services."
if ($manifest.PSObject.Properties['companionCommit']) {
    Write-Output "Built from Companion $($manifest.companionCommit)."
}
