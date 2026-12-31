# Part of the app runs as an administrator. Check, without running it, that the
# built executable loads libraries from System32 only.
param([Parameter(Mandatory)][string]$Path)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
$dumpbin = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -find 'VC\Tools\MSVC\*\bin\Hostx64\x64\dumpbin.exe' |
    Sort-Object -Descending | Select-Object -First 1
if ($LASTEXITCODE -or !$dumpbin) { throw 'Install the Visual Studio x64 C++ build tools to check the executable.' }

$file = (Resolve-Path -LiteralPath $Path).ProviderPath
$language = $env:VSLANG
try {
    # Fail closed if the tool cannot report the load configuration in English.
    $env:VSLANG = '1033'
    $config = & $dumpbin /nologo /loadconfig /imports $file
    if ($LASTEXITCODE) { throw "Cannot inspect the load configuration of $file." }
    if (!($config -match '^\s*0800\s+Dependent Load Flag\s*$')) {
        throw "Expected System32-only dependent loads (/DEPENDENTLOADFLAG:0x800) in $file."
    }
    if (!($config -match '^\s*[0-9a-f]+\s+SetDefaultDllDirectories\s*$')) {
        throw "Missing SetDefaultDllDirectories import in $file."
    }
} finally {
    $env:VSLANG = $language
}
