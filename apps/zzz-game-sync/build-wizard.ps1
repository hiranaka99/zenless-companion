# Called by build-pilot.ps1 after signing the desktop. Tests use an inert fixture.
[CmdletBinding(DefaultParameterSetName='Sign')]
param(
    [Parameter(Mandatory)][string]$Directory,
    [Parameter(Mandatory, ParameterSetName='Sign')][string]$SignTool,
    [Parameter(Mandatory, ParameterSetName='Sign')][ValidatePattern('^[0-9A-Fa-f]{40}$')][string]$Thumbprint,
    [Parameter(ParameterSetName='Sign')][switch]$Real,
    [Parameter(Mandatory, ParameterSetName='Check')][switch]$CompileCheck
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$compiler = @(
    "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe"
    "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
) | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
if (!$compiler) { throw 'Install Inno Setup 6.5 or later in its default location.' }
$version = (Get-Content -LiteralPath "$PSScriptRoot\..\zzz-frontend\package.json" -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Unexpected desktop version.' }
$Directory = (Resolve-Path -LiteralPath $Directory).Path
if ($CompileCheck) {
    $desktop = Join-Path $Directory 'fixture.txt'
    $options = @('/DCompileCheck', "/DTestRoot=$Directory")
} else {
    $desktop = Join-Path $Directory 'companion-installed.exe'
    $options = @('/Spilot=$q' + $SignTool + '$q sign /fd SHA256 /s My /sha1 ' + $Thumbprint + ' $f')
    if ($Real) { $options += '/DRealCapture' }
}
$hash = (Get-FileHash -LiteralPath $desktop -Algorithm SHA256).Hash
& $compiler /Q "/O$Directory" "/DDesktop=$desktop" "/DDesktopHash=$hash" "/DDesktopVersion=$version" @options "$PSScriptRoot\setup\companion.iss"
if ($LASTEXITCODE) { throw 'Inno Setup compilation failed.' }
