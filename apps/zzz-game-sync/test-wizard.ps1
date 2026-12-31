# Compile the same file, shortcut and uninstall rules in a private temp tree.
# The unsigned test build cannot run the launcher, register an app or request UAC.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$base = (Get-Item -LiteralPath ([IO.Path]::GetTempPath())).FullName
$name = "zc-wizard-$([guid]::NewGuid())"
$root = (New-Item -ItemType Directory -Path (Join-Path $base $name)).FullName
$setup = Join-Path $root 'companion-wizard.exe'
$app = Join-Path $root 'app\Zenless Companion.exe'
$link = Join-Path $root 'links\Zenless Companion.lnk'
$uninstall = Join-Path $root 'app\unins000.exe'
$fixture = Join-Path $root 'fixture.txt'
$notes = Join-Path $root 'app\notes.txt'

function Invoke-WizardTest([string]$Path, [string]$Step) {
    $log = Join-Path $base "$name-$Step.log"
    $process = Start-Process -FilePath $Path -ArgumentList "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /LOG=""$log""" -WindowStyle Hidden -Wait -PassThru
    if ($process.ExitCode) { throw "$Step failed. See $log." }
}
try {
    Set-Content -LiteralPath $fixture -Value 'Synthetic desktop fixture'
    & "$PSScriptRoot\build-wizard.ps1" -CompileCheck -Directory $root
    Invoke-WizardTest $setup install
    $shell = New-Object -ComObject WScript.Shell
    if ($shell.CreateShortcut($link).TargetPath -ne $app) { throw 'Incorrect shortcut.' }
    Set-Content -LiteralPath $notes -Value 'Keep this file.'
    Set-Content -LiteralPath $app -Value 'Needs repair'
    Invoke-WizardTest $setup repair
    if ((Get-FileHash $app).Hash -ne (Get-FileHash $fixture).Hash) { throw 'Repair failed.' }
    Invoke-WizardTest $uninstall uninstall
    if ((Test-Path -LiteralPath $app) -or (Test-Path -LiteralPath $link) -or !(Test-Path -LiteralPath $notes)) {
        throw 'Unexpected app, shortcut or data state after removal.'
    }
    Invoke-WizardTest $setup reinstall
    $shortcut = $shell.CreateShortcut($link)
    $shortcut.TargetPath = $notes
    $shortcut.Save()
    Invoke-WizardTest $uninstall remove
    if ($shell.CreateShortcut($link).TargetPath -ne $notes -or
        (Get-Content -LiteralPath $notes -Raw).Trim() -ne 'Keep this file.') {
        throw 'Repurposed shortcut or unrelated file changed.'
    }
    Write-Output 'PASS: Inno install, repair, uninstall, reinstall and shortcut ownership.'
} finally {
    $target = (Resolve-Path -LiteralPath $root).Path
    if ($target -ne (Join-Path $base $name)) { throw 'Unexpected wizard test directory.' }
    Remove-Item -LiteralPath $target -Recurse -Force
}
