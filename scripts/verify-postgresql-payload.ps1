<#
.SYNOPSIS
Validates the bundled PostgreSQL payload for Innowit One.

.DESCRIPTION
The installer ships a portable PostgreSQL 16 runtime under
`src-tauri/postgresql/{bin,lib,share}`. The application resolves the runtime
relative to the installed executable (see src-tauri/src/config.rs) and runs:
  - initdb.exe -D <data> -U postgres --auth=trust --encoding=UTF8 --locale=C
  - postgres.exe -D <data> -p <port> -h 127.0.0.1

A curated subset of `bin` is NOT sufficient: initdb.exe links against
libintl-9.dll/libiconv-2.dll, and PostgreSQL resolves `share/` (postgres.bki,
timezone data, postgresql.conf.sample) and `lib/` (extension/plugin modules)
from the parent of `bin`. Missing files surface at first run as
Windows exit code 0xC0000135 (STATUS_DLL_NOT_FOUND, decimal -1073741515).

This script asserts the payload is structurally complete and actually
executes the bundled binaries (version probes plus a real initdb smoke test
into a throwaway directory). Exit code 0 means the payload can initialize a
cluster on this machine; 1 means it cannot.

.PARAMETER PayloadDir
Path to the payload root that contains bin/, lib/, share/.

.PARAMETER SkipInitSmokeTest
Skip the real initdb run (structure and version probes only).

.EXAMPLE
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-postgresql-payload.ps1
#>
[CmdletBinding()]
param(
    [string]$PayloadDir = "src-tauri/postgresql",
    [switch]$SkipInitSmokeTest
)

$ErrorActionPreference = "Stop"

function Assert-Path {
    param([string]$Path, [string]$Kind = "Path")

    if (-not (Test-Path $Path)) {
        throw "$Kind missing: $Path"
    }
    if ((Get-Item $Path).PSIsContainer -eq $false -and (Get-Item $Path).Length -eq 0) {
        throw "$Kind is empty: $Path"
    }
}

if (-not (Test-Path $PayloadDir -PathType Container)) {
    Write-Error "Payload directory not found: $PayloadDir"
    exit 1
}

$PayloadDir = (Resolve-Path $PayloadDir).Path
$binDir = Join-Path $PayloadDir "bin"
$libDir = Join-Path $PayloadDir "lib"
$shareDir = Join-Path $PayloadDir "share"

Write-Host "=== Validating PostgreSQL payload: $PayloadDir ===" -ForegroundColor Cyan

try {
    # 1. Required executables.
    $requiredBinaries = @("initdb.exe", "postgres.exe", "pg_ctl.exe")
    foreach ($name in $requiredBinaries) {
        Assert-Path (Join-Path $binDir $name) "Executable"
    }

    # 2. Runtime DLLs must sit next to the executables. initdb.exe needs these
    #    explicitly; relying on a hardcoded subset is exactly the regression
    #    this validator exists to prevent, so require the full bin tree.
    Assert-Path $binDir "bin directory"
    $binDlls = @(Get-ChildItem $binDir -Filter *.dll -File -ErrorAction SilentlyContinue)
    if ($binDlls.Count -lt 1) {
        throw "bin/ contains no DLLs; the portable runtime was not copied completely"
    }
    foreach ($requiredDll in @("libintl-9.dll", "libiconv-2.dll", "libcrypto-3-x64.dll", "libssl-3-x64.dll")) {
        Assert-Path (Join-Path $binDir $requiredDll) "Runtime DLL"
    }

    # 2b. App-local Microsoft Visual C++ runtime (DEF-004).
    #     PostgreSQL 16 is MSVC-built and imports vcruntime140.dll,
    #     vcruntime140_1.dll and msvcp140.dll. Unlike the api-ms-win-crt-*/UCRT
    #     DLLs (OS components on Windows 10+) these are NOT part of Windows and
    #     must ship app-local in the payload.
    foreach ($vcDll in @("vcruntime140.dll", "vcruntime140_1.dll", "msvcp140.dll")) {
        $vcPath = Join-Path $binDir $vcDll
        if (-not (Test-Path $vcPath)) {
            throw "app-local VC++ runtime missing: $vcDll in $binDir (run scripts/download-postgresql.ps1)"
        }
        $vcVersion = (Get-Item $vcPath).VersionInfo.FileVersion
        Write-Host "  VC runtime $vcDll -> $vcVersion" -ForegroundColor Green
    }

    # 3. lib/ supplies extension and plugin modules loaded by the server.
    Assert-Path $libDir "lib directory"
    $libDlls = @(Get-ChildItem $libDir -Filter *.dll -File -ErrorAction SilentlyContinue)
    if ($libDlls.Count -lt 1) {
        throw "lib/ contains no DLLs; PostgreSQL extension modules are missing"
    }

    # 4. share/ supplies initdb's catalogue and timezone data.
    Assert-Path $shareDir "share directory"
    foreach ($requiredShare in @("postgres.bki", "postgresql.conf.sample", "errcodes.txt", "snowball_create.sql")) {
        Assert-Path (Join-Path $shareDir $requiredShare) "Share file"
    }
    Assert-Path (Join-Path $shareDir "timezone") "Timezone data directory"
    $tzFiles = @(Get-ChildItem (Join-Path $shareDir "timezone") -Recurse -File -ErrorAction SilentlyContinue)
    if ($tzFiles.Count -lt 50) {
        throw "share/timezone contains only $($tzFiles.Count) files; timezone data is incomplete"
    }

    # 5. Execute the bundled binaries with PATH scrubbed to binDir + System32.
    #    This ensures no global PostgreSQL installation satisfies DLL loads.
    #    Note: api-ms-win-crt-*/UCRT DLLs are OS components on Windows 10+, while
    #    vcruntime*/msvcp* are app-local and asserted above.
    $savedPath = $env:PATH
    $env:PATH = "$binDir;$env:SystemRoot\System32"
    try {
        foreach ($exe in @("initdb.exe", "postgres.exe")) {
            $exePath = Join-Path $binDir $exe
            $output = & $exePath --version 2>&1
            if ($LASTEXITCODE -ne 0) {
                throw "$exe --version failed with exit code $LASTEXITCODE (0x{0:X8}); output: $output" -f ($LASTEXITCODE -band 0xFFFFFFFF)
            }
            Write-Host "  $exe --version -> $output" -ForegroundColor Green
        }

        # 6. Real initdb smoke test, mirroring src-tauri/src/sidecar.rs exactly.
        if (-not $SkipInitSmokeTest) {
            $smokeData = Join-Path $env:TEMP ("innowit-pg-smoke-" + [guid]::NewGuid().ToString("N"))
            try {
                New-Item -ItemType Directory -Path $smokeData -Force | Out-Null
                $initOutput = & (Join-Path $binDir "initdb.exe") `
                    -D $smokeData -U postgres --auth=trust --encoding=UTF8 --locale=C 2>&1
                if ($LASTEXITCODE -ne 0) {
                    $tail = ($initOutput | Select-Object -Last 15) -join [Environment]::NewLine
                    throw "initdb smoke test failed with exit code $LASTEXITCODE (0x{0:X8}):{1}{2}" -f (($LASTEXITCODE -band 0xFFFFFFFF)), [Environment]::NewLine, $tail
                }
                $versionFile = Join-Path $smokeData "PG_VERSION"
                if (-not (Test-Path $versionFile)) {
                    throw "initdb reported success but did not create PG_VERSION"
                }
                $pgVersion = (Get-Content $versionFile -Raw).Trim()
                Write-Host "  initdb smoke test -> PG_VERSION=$pgVersion" -ForegroundColor Green
            } finally {
                if (Test-Path $smokeData) { Remove-Item $smokeData -Recurse -Force -ErrorAction SilentlyContinue }
            }
        }
    } finally {
        $env:PATH = $savedPath
    }

    $totalMb = [math]::Round(((Get-ChildItem $PayloadDir -Recurse -File | Measure-Object Length -Sum).Sum / 1MB), 1)
    Write-Host "PASS PostgreSQL payload is complete ($totalMb MB, bin=$($binDlls.Count) DLLs, lib=$($libDlls.Count) DLLs)" -ForegroundColor Green
    Write-Host "VC runtime: app-local OK" -ForegroundColor Green
    exit 0
} catch {
    Write-Host "FAIL PostgreSQL payload invalid: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
