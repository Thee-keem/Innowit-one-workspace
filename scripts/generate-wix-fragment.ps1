<#
.SYNOPSIS
Generates WiX fragment for PostgreSQL binaries from the downloaded binaries.

.DESCRIPTION
Scans the src-tauri/postgresql directory and generates a WiX fragment (.wxs) file
with all the necessary Component and File elements for the PostgreSQL binaries
and share directory. This fragment is then included in the MSI build.
#>

param(
    [string]$PostgreSQLDir = "src-tauri/postgresql",
    [string]$OutputFile = "src-tauri/wix/fragments/postgresql-generated.wxs",
    [string]$ComponentGroupId = "PostgreSQLBinaries",
    [string]$ShareComponentGroupId = "PostgreSQLShare"
)

$ErrorActionPreference = "Stop"

Write-Host "=== Generating WiX Fragment for PostgreSQL ===" -ForegroundColor Cyan

$binDir = Join-Path $PostgreSQLDir "bin"
$shareDir = Join-Path $PostgreSQLDir "share"

if (-not (Test-Path $binDir)) {
    Write-Error "PostgreSQL bin directory not found: $binDir"
    exit 1
}

# Get all files in bin directory
$binFiles = Get-ChildItem $binDir -File | Sort-Object Name
$shareFiles = @()
if (Test-Path $shareDir) {
    $shareFiles = Get-ChildItem $shareDir -File -Recurse | Sort-Object FullName
}

Write-Host "Found $($binFiles.Count) binaries and $($shareFiles.Count) share files" -ForegroundColor Green

# Generate WiX fragment
$wix = @()
$wix += '<?xml version="1.0" encoding="utf-8"?>'
$wix += '<Wix xmlns="http://schemas.microsoft.com/wix/2006/wi">'
$wix += '  <Fragment>'
$wix += '    <DirectoryRef Id="INSTALLDIR">'
$wix += '      <Directory Id="DIR_POSTGRESQL" Name="postgresql">'
$wix += '        <Directory Id="DIR_POSTGRESQL_BIN" Name="bin" />'
$wix += '        <Directory Id="DIR_POSTGRESQL_SHARE" Name="share" />'
$wix += '      </Directory>'
$wix += '    </DirectoryRef>'
$wix += ''

# Binaries ComponentGroup
$wix += "    <ComponentGroup Id=`"$ComponentGroupId`">"
foreach ($file in $binFiles) {
    $id = "FILE_PG_" + ($file.BaseName -replace '[^a-zA-Z0-9_]', '_') + "_" + [System.Guid]::NewGuid().ToString("N").Substring(0, 8)
    $compId = "CMP_PG_" + ($file.BaseName -replace '[^a-zA-Z0-9_]', '_') + "_" + [System.Guid]::NewGuid().ToString("N").Substring(0, 8)
    $guid = "{" + [System.Guid]::NewGuid().ToString().ToUpper() + "}"
    $sourcePath = "..\postgresql\bin\" + $file.Name
    $wix += "      <Component Id=`"$compId`" Guid=`"$guid`" Directory=`"DIR_POSTGRESQL_BIN`">"
    $wix += "        <File Id=`"$id`" Source=`"$sourcePath`" KeyPath=`"yes`" />"
    $wix += "      </Component>"
}
$wix += "    </ComponentGroup>"
$wix += ''

# Share ComponentGroup
if ($shareFiles.Count -gt 0) {
    $wix += "    <ComponentGroup Id=`"$ShareComponentGroupId`">"
    foreach ($file in $shareFiles) {
        $relPath = $file.FullName.Substring($shareDir.Length + 1).Replace('\', '\\')
        $id = "FILE_PG_SHARE_" + ($relPath -replace '[^a-zA-Z0-9_]', '_') + "_" + [System.Guid]::NewGuid().ToString("N").Substring(0, 8)
        $compId = "CMP_PG_SHARE_" + ($relPath -replace '[^a-zA-Z0-9_]', '_') + "_" + [System.Guid]::NewGuid().ToString("N").Substring(0, 8)
        $guid = "{" + [System.Guid]::NewGuid().ToString().ToUpper() + "}"
        $sourcePath = "..\postgresql\share\" + $relPath
        $wix += "      <Component Id=`"$compId`" Guid=`"$guid`" Directory=`"DIR_POSTGRESQL_SHARE`">"
        $wix += "        <File Id=`"$id`" Source=`"$sourcePath`" KeyPath=`"yes`" />"
        $wix += "      </Component>"
    }
    $wix += "    </ComponentGroup>"
    $wix += ''
}

$wix += '  </Fragment>'
$wix += '</Wix>'

# Write output
Set-Content -Path $OutputFile -Value ($wix -join "`n") -Encoding UTF8
Write-Host "Generated: $OutputFile" -ForegroundColor Green