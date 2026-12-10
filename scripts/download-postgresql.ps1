<#
.SYNOPSIS
Stages the portable PostgreSQL 16 runtime bundled with the Innowit One installer.

.DESCRIPTION
Produces a complete payload at `src-tauri/postgresql/{bin,lib,share}`.

Two modes:
  1. Download (default) - fetches the official EDB Windows x64 binaries zip and
     copies the whole `pgsql` runtime from it.
  2. Offline (-SourceDir) - copies from an existing PostgreSQL installation or
     extracted archive. Split installations are supported via -ShareSourceDir
     and -LibSourceDir (for example, an EDB `pgsql` tree that has bin+lib but
     no share, paired with an installed server's share directory).

The previous implementation copied a hand-maintained subset of `bin` and only
`share`, which omitted `lib/` and transitively required DLLs. First run then
failed inside initdb with Windows status 0xC0000135 (DLL not found). This
script copies the runtime trees intact and finishes by running
scripts/verify-postgresql-payload.ps1, which executes the staged initdb
against a throwaway data directory.

.PARAMETER PostgreSQLVersion
PostgreSQL version label used in download mode.

.PARAMETER DownloadUrl
EDB binaries zip URL used in download mode.

.PARAMETER OutputDir
Payload root. Defaults to src-tauri/postgresql.

.PARAMETER SourceDir
Offline source runtime root (must contain bin/).

.PARAMETER LibSourceDir
Optional overrides for lib/ and share/ when the source tree is split.

.PARAMETER ShareSourceDir
Optional overrides for lib/ and share/ when the source tree is split.

.PARAMETER Force
Replace an existing payload. Without it, an existing payload is left untouched
and still validated.

.PARAMETER VCRuntimeDir
Directory holding the Microsoft Visual C++ 2015-2022 x64 runtime DLLs
(vcruntime140.dll, vcruntime140_1.dll, msvcp140.dll, concrt140.dll). When
omitted, the script resolves them from the Visual Studio redist tree
(VCToolsRedistDir or Program Files\Microsoft Visual Studio) and finally from
System32. These DLLs are staged app-local next to the PostgreSQL binaries
because PostgreSQL loads them from its own directory and a clean machine does
not have the VC++ redistributable installed (DEF-004).

.PARAMETER SkipInitSmokeTest
Run structural/version validation only, skipping the real initdb run.

.EXAMPLE
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/download-postgresql.ps1 -Force

.EXAMPLE
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/download-postgresql.ps1 `
  -SourceDir "C:\Users\me\postgresql\pgsql" `
  -ShareSourceDir "C:\Program Files\PostgreSQL\16\share" -Force
#>
[CmdletBinding()]
param(
    [string]$PostgreSQLVersion = "16.4",
    [string]$DownloadUrl = "https://get.enterprisedb.com/postgresql/postgresql-16.4-1-windows-x64-binaries.zip",
    [string]$OutputDir = "src-tauri/postgresql",
    [string]$SourceDir = "",
    [string]$LibSourceDir = "",
    [string]$ShareSourceDir = "",
    [string]$VCRuntimeDir = "",
    [switch]$Force,
    [switch]$SkipInitSmokeTest
)

$ErrorActionPreference = "Stop"
$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$validator = Join-Path $scriptRoot "verify-postgresql-payload.ps1"

$binDest = Join-Path $OutputDir "bin"
$libDest = Join-Path $OutputDir "lib"
$shareDest = Join-Path $OutputDir "share"

function Copy-RuntimeTree {
    param(
        [string]$Source,
        [string]$Destination,
        [string]$Label
    )

    if (-not (Test-Path $Source -PathType Container)) {
        throw "Source $Label directory not found: $Source"
    }

    if (Test-Path $Destination) {
        Remove-Item $Destination -Recurse -Force
    }
    New-Item -ItemType Directory -Path $Destination -Force | Out-Null

    # Copy the tree intact. Excluding nothing is deliberate: PostgreSQL resolves
    # runtime files relative to bin/ and a curated subset breaks first run.
    Copy-Item -Path (Join-Path $Source "*") -Destination $Destination -Recurse -Force

    $fileCount = @(Get-ChildItem $Destination -Recurse -File).Count
    $sizeMb = [math]::Round(((Get-ChildItem $Destination -Recurse -File | Measure-Object Length -Sum).Sum / 1MB), 1)
    Write-Host "  Copied $Label -> $Destination ($fileCount files, $sizeMb MB)" -ForegroundColor Green
}

# ---------------------------------------------------------------------------
# App-local Microsoft Visual C++ runtime (DEF-004)
# PostgreSQL 16 is MSVC-built and imports VCRUNTIME140.dll, VCRUNTIME140_1.dll
# and MSVCP140.dll from its own directory. A clean Windows install without the
# VC++ 2015-2022 redistributable fails initdb with 0xC0000135. Staging the
# Microsoft redistributable binaries next to postgres.exe is Microsoft's
# supported app-local deployment.
# ---------------------------------------------------------------------------
$vcRequiredDlls = @("vcruntime140.dll", "vcruntime140_1.dll", "msvcp140.dll")
$vcOptionalDlls = @("concrt140.dll")

function Resolve-VCRuntimeSource {
    param([string]$PreferredDir)

    if ($PreferredDir) {
        if (-not (Test-Path $PreferredDir -PathType Container)) {
            throw "VCRuntimeDir not found: $PreferredDir"
        }
        $missing = $vcRequiredDlls | Where-Object { -not (Test-Path (Join-Path $PreferredDir $_)) }
        if ($missing.Count -gt 0) {
            throw "VCRuntimeDir '$PreferredDir' is missing required DLLs: $($missing -join ', ')"
        }
        return (Resolve-Path $PreferredDir).Path
    }

    if ($env:VCToolsRedistDir -and (Test-Path $env:VCToolsRedistDir -PathType Container)) {
        $crt = Get-ChildItem $env:VCToolsRedistDir -Recurse -Directory -Filter "Microsoft.VC*.CRT" -ErrorAction SilentlyContinue |
            Where-Object { $_.FullName -match '\\x64\\' } |
            Sort-Object FullName -Descending |
            Select-Object -First 1
        if ($crt) { return $crt.FullName }
    }

    $vsRoots = @("C:\Program Files\Microsoft Visual Studio", "C:\Program Files (x86)\Microsoft Visual Studio")
    $candidates = foreach ($root in $vsRoots) {
        if (Test-Path $root -PathType Container) {
            Get-ChildItem $root -Recurse -Depth 6 -Directory -Filter "Microsoft.VC*.CRT" -ErrorAction SilentlyContinue |
                Where-Object { $_.FullName -match '\\x64\\' }
        }
    }
    $best = $candidates | Sort-Object FullName -Descending | Select-Object -First 1
    if ($best) { return $best.FullName }

    $system32 = Join-Path $env:SystemRoot "System32"
    $systemMissing = $vcRequiredDlls | Where-Object { -not (Test-Path (Join-Path $system32 $_)) }
    if ($systemMissing.Count -eq 0) { return $system32 }

    throw ("Could not locate the Microsoft Visual C++ 2015-2022 x64 runtime. " +
        "Install 'Microsoft Visual C++ 2015-2022 Redistributable (x64)' or pass " +
        "-VCRuntimeDir pointing at VC\Redist\MSVC\<version>\x64\Microsoft.VC143.CRT. " +
        "Missing: $($systemMissing -join ', ')")
}

function Install-VCRuntimeDlls {
    param(
        [string]$DestinationBin,
        [string]$PreferredDir
    )

    if (-not (Test-Path $DestinationBin -PathType Container)) {
        New-Item -ItemType Directory -Path $DestinationBin -Force | Out-Null
    }

    $needed = $vcRequiredDlls | Where-Object { -not (Test-Path (Join-Path $DestinationBin $_)) }
    if ($needed.Count -eq 0) {
        Write-Host "  App-local VC++ runtime already present in $DestinationBin" -ForegroundColor Green
        return
    }

    $sourceDir = Resolve-VCRuntimeSource -PreferredDir $PreferredDir
    Write-Host "  App-local VC++ runtime source: $sourceDir" -ForegroundColor Cyan

    foreach ($dll in $needed) {
        $source = Join-Path $sourceDir $dll
        if (-not (Test-Path $source)) {
            throw ("Required VC++ runtime DLL '$dll' not found in '$sourceDir'. " +
                "Install 'Microsoft Visual C++ 2015-2022 Redistributable (x64)' or pass " +
                "-VCRuntimeDir pointing at VC\Redist\MSVC\<version>\x64\Microsoft.VC143.CRT.")
        }
        $dest = Join-Path $DestinationBin $dll
        Copy-Item $source $dest -Force
        $version = (Get-Item $dest).VersionInfo.FileVersion
        Write-Host "    $dll ($version)" -ForegroundColor Green
    }

    foreach ($dll in $vcOptionalDlls) {
        $dest = Join-Path $DestinationBin $dll
        if (Test-Path $dest) { continue }
        $source = Join-Path $sourceDir $dll
        if (Test-Path $source) {
            Copy-Item $source $dest -Force
            $version = (Get-Item $dest).VersionInfo.FileVersion
            Write-Host "    $dll ($version) [optional]" -ForegroundColor Green
        } else {
            Write-Host "    $dll not found at source; skipped (optional)" -ForegroundColor Yellow
        }
    }
}

Write-Host "=== Innowit One PostgreSQL payload staging ===" -ForegroundColor Cyan
Write-Host "Output: $OutputDir" -ForegroundColor Gray

$existingBin = Test-Path (Join-Path $binDest "initdb.exe")

if ($existingBin -and -not $Force) {
    Write-Host "Payload already staged. Use -Force to rebuild; validating existing payload." -ForegroundColor Yellow
    # Top up the app-local VC++ runtime even without -Force: older payloads were
    # staged before DEF-004 was fixed and must be upgraded in place.
    Install-VCRuntimeDlls -DestinationBin $binDest -PreferredDir $VCRuntimeDir
} else {
    $tempExtract = $null
    $zipPath = $null

    try {
        if ($SourceDir) {
            $sourceRoot = (Resolve-Path $SourceDir).Path
            Write-Host "Offline mode. Source: $sourceRoot" -ForegroundColor Cyan
        } else {
            Write-Host "Download mode. PostgreSQL $PostgreSQLVersion" -ForegroundColor Cyan
            $zipPath = Join-Path $env:TEMP "postgresql-$PostgreSQLVersion-windows-x64-binaries.zip"
            $tempExtract = Join-Path $env:TEMP ("innowit-pg-extract-" + [guid]::NewGuid().ToString("N"))

            Invoke-WebRequest -Uri $DownloadUrl -OutFile $zipPath -UseBasicParsing
            Write-Host "  Downloaded: $zipPath" -ForegroundColor Green

            New-Item -ItemType Directory -Path $tempExtract -Force | Out-Null
            Expand-Archive -Path $zipPath -DestinationPath $tempExtract -Force

            $pgsqlDir = Get-ChildItem $tempExtract -Directory |
                Where-Object { $_.Name -eq "pgsql" -or $_.Name -like "postgresql*" } |
                Select-Object -First 1
            if (-not $pgsqlDir) {
                throw "Could not find the pgsql directory inside $zipPath"
            }
            $sourceRoot = $pgsqlDir.FullName
        }

        $sourceBin = Join-Path $sourceRoot "bin"
        if (-not (Test-Path (Join-Path $sourceBin "initdb.exe"))) {
            throw "initdb.exe not found under $sourceBin"
        }

        $sourceLib = if ($LibSourceDir) { (Resolve-Path $LibSourceDir).Path } else { Join-Path $sourceRoot "lib" }
        $sourceShare = if ($ShareSourceDir) { (Resolve-Path $ShareSourceDir).Path } else { Join-Path $sourceRoot "share" }

        New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null

        Write-Host "Staging runtime trees..." -ForegroundColor Cyan
        Copy-RuntimeTree -Source $sourceBin -Destination $binDest -Label "bin"
        Copy-RuntimeTree -Source $sourceLib -Destination $libDest -Label "lib"
        Copy-RuntimeTree -Source $sourceShare -Destination $shareDest -Label "share"

        Install-VCRuntimeDlls -DestinationBin $binDest -PreferredDir $VCRuntimeDir
    } finally {
        if ($tempExtract -and (Test-Path $tempExtract)) { Remove-Item $tempExtract -Recurse -Force -ErrorAction SilentlyContinue }
        if ($zipPath -and (Test-Path $zipPath)) { Remove-Item $zipPath -Force -ErrorAction SilentlyContinue }
    }
}

if (-not (Test-Path $validator)) {
    Write-Error "Payload validator not found: $validator"
    exit 1
}

if ($SkipInitSmokeTest) {
    & $validator -PayloadDir $OutputDir -SkipInitSmokeTest
} else {
    & $validator -PayloadDir $OutputDir
}

exit $LASTEXITCODE
