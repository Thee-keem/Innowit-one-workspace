<#
.SYNOPSIS
Verifies the Prisma migration chain on isolated databases.

.DESCRIPTION
Reproduces and gates the IOU-MIGRATION-001 defect: the migration chain
referenced "Shipment"/"ThreeWayMatch" without any migration creating them, so
a fresh database aborted with P3018 / 42P01.

Runs two independent paths against throwaway databases:

  FRESH    - empty database, full `prisma migrate deploy` must apply all
             migrations, including the repair migration ordered before
             20261128_phase5_idempotency.

  UPGRADE  - database already carrying the historical migration history
             (0_init .. 20261203, with the procurement tables created out of
             band, exactly like environments where 20261128 was applied before
             this repair existed). The repair migration is then deployed and
             must apply cleanly as an idempotent no-op.

Finally it runs `prisma migrate diff` against the fresh database and asserts
that no residual drift remains for Shipment, ShipmentLine, ThreeWayMatch, or
GoodsReceiptNote.

SAFETY
The script only ever creates/drops databases whose name starts with
`innowit_one_gate_`. It refuses to run against `innowit_one` (production) or
any other name, and it never reads the repository .env.

.PARAMETER PgHost
PostgreSQL host. Default localhost.

.PARAMETER PgPort
PostgreSQL port. Default 5432.

.PARAMETER PgUser
PostgreSQL user. Default postgres.

.PARAMETER PgPassword
PostgreSQL password. Default postgres. Also settable via PGPASSWORD.

.PARAMETER PsqlPath
Path to psql.exe. Defaults to the newest installed PostgreSQL client found.

.PARAMETER KeepDatabases
Keep the gate databases for inspection instead of dropping them.

.EXAMPLE
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-migrations.ps1
#>
[CmdletBinding()]
param(
    [string]$PgHost = "localhost",
    [int]$PgPort = 5432,
    [string]$PgUser = "postgres",
    [string]$PgPassword = "postgres",
    [string]$PsqlPath = "",
    [switch]$KeepDatabases
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Push-Location $repoRoot
$freshDb = "innowit_one_gate_fresh"
$upgradeDb = "innowit_one_gate_upgrade"
$repairMigration = "20261127_phase5_procurement_core"
$targetTables = @("Shipment", "ShipmentLine", "ThreeWayMatch", "GoodsReceiptNote")

# --- Hard safety guard -------------------------------------------------------
foreach ($db in @($freshDb, $upgradeDb)) {
    if ($db -eq "innowit_one" -or $db -notmatch '^innowit_one_gate_[a-z0-9_]+$') {
        Write-Error "Refusing to run against unsafe database name: $db"
        exit 1
    }
}

if (-not $PsqlPath) {
    $candidates = @(
        "C:\Program Files\PostgreSQL\17\bin\psql.exe",
        "C:\Program Files\PostgreSQL\16\bin\psql.exe"
    )
    $PsqlPath = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $PsqlPath -or -not (Test-Path $PsqlPath)) {
    Write-Error "psql.exe not found. Pass -PsqlPath."
    exit 1
}

$env:PGPASSWORD = $PgPassword
$failed = $false
$tempDirs = @()

function Invoke-Native {
    param([string]$FilePath, [string[]]$Arguments)

    # Native stderr becomes an ErrorRecord when merged; keep it non-terminating
    # so success/failure is decided by the process exit code, not by notices.
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $output = & $FilePath @Arguments 2>&1
        $exit = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $previous
    }
    return @{ Output = ($output | Out-String); ExitCode = $exit }
}

function Invoke-Psql {
    param([string]$Database, [string]$Sql)
    $run = Invoke-Native -FilePath $PsqlPath -Arguments @(
        "-h", $PgHost, "-p", "$PgPort", "-U", $PgUser, "-d", $Database,
        "-t", "-A", "-v", "ON_ERROR_STOP=1", "-c", $Sql
    )
    if ($run.ExitCode -ne 0) {
        throw "psql failed on $Database`: $($run.Output)"
    }
    return $run.Output.Trim()
}

function Invoke-PsqlFile {
    param([string]$Database, [string]$File)
    $run = Invoke-Native -FilePath $PsqlPath -Arguments @(
        "-h", $PgHost, "-p", "$PgPort", "-U", $PgUser, "-d", $Database,
        "-q", "-v", "ON_ERROR_STOP=1", "-f", $File
    )
    if ($run.ExitCode -ne 0) {
        throw "psql -f $File failed on $Database`: $($run.Output)"
    }
}

function Assert-Equal {
    param([string]$Label, $Expected, $Actual)
    if ("$Expected" -ne "$Actual") {
        throw "$Label expected '$Expected' but got '$Actual'"
    }
    Write-Host "    ok  $Label = $Actual" -ForegroundColor Green
}

function New-MigrationWorkspace {
    param([string]$Label, [string[]]$Exclude)

    $root = Join-Path $env:TEMP ("innowit-mig-" + $Label + "-" + [guid]::NewGuid().ToString("N"))
    $migDir = Join-Path $root "migrations"
    New-Item -ItemType Directory -Path $migDir -Force | Out-Null
    Copy-Item (Join-Path $repoRoot "prisma\schema.prisma") (Join-Path $root "schema.prisma")
    Get-ChildItem (Join-Path $repoRoot "prisma\migrations") -Directory |
        Where-Object { $Exclude -notcontains $_.Name } |
        ForEach-Object { Copy-Item $_.FullName (Join-Path $migDir $_.Name) -Recurse }
    $script:tempDirs += $root
    return $root
}

function Invoke-MigrateDeploy {
    param([string]$SchemaPath, [string]$Database)

    $env:DATABASE_URL = "postgresql://${PgUser}:${PgPassword}@${PgHost}:${PgPort}/${Database}?schema=public"
    $run = Invoke-Native -FilePath "npx.cmd" -Arguments @("prisma", "migrate", "deploy", "--schema", $SchemaPath)
    if ($run.ExitCode -ne 0) {
        $tail = ($run.Output -split "`r?`n" | Select-Object -Last 25) -join [Environment]::NewLine
        throw "prisma migrate deploy failed (exit $($run.ExitCode)) on $Database`n$tail"
    }
    return $run.Output
}

function Reset-Database {
    param([string]$Database)
    Invoke-Psql -Database "postgres" -Sql "DROP DATABASE IF EXISTS ""$Database"";" | Out-Null
    Invoke-Psql -Database "postgres" -Sql "CREATE DATABASE ""$Database"";" | Out-Null
}

function Get-MigrationStats {
    param([string]$Database)
    $row = Invoke-Psql -Database $Database -Sql "SELECT count(*) || '|' || count(*) FILTER (WHERE finished_at IS NULL) FROM ""_prisma_migrations"";"
    if ($row -match '^(\d+)\|(\d+)$') {
        return @{ Applied = [int]$Matches[1]; Unfinished = [int]$Matches[2] }
    }
    throw "Unexpected migration stats output: $row"
}

function Assert-TargetTables {
    param([string]$Database)
    $tables = @(Invoke-Psql -Database $Database -Sql "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('Shipment','ShipmentLine','ThreeWayMatch','GoodsReceiptNote') ORDER BY 1;") -split "`r?`n" |
        ForEach-Object { $_.Trim() } |
        Where-Object { $_ }
    foreach ($table in $targetTables) {
        if ($tables -notcontains $table) {
            throw "Table missing on $Database`: $table"
        }
    }
    Write-Host "    ok  all 4 procurement tables present" -ForegroundColor Green
}

try {
    Write-Host "=== Migration gate: FRESH database ($freshDb) ===" -ForegroundColor Cyan
    Reset-Database -Database $freshDb
    Invoke-MigrateDeploy -SchemaPath (Join-Path $repoRoot "prisma\schema.prisma") -Database $freshDb | Out-Null
    $stats = Get-MigrationStats -Database $freshDb
    Assert-Equal -Label "fresh applied migrations" -Expected 16 -Actual $stats.Applied
    Assert-Equal -Label "fresh unfinished migrations" -Expected 0 -Actual $stats.Unfinished
    $order = Invoke-Psql -Database $freshDb -Sql "SELECT string_agg(migration_name, ',' ORDER BY migration_name) FROM ""_prisma_migrations"" WHERE migration_name IN ('${repairMigration}','20261128_phase5_idempotency');"
    Assert-Equal -Label "repair ordered before idempotency" -Expected "$repairMigration,20261128_phase5_idempotency" -Actual $order
    Assert-TargetTables -Database $freshDb

    Write-Host "=== Migration gate: UPGRADE database ($upgradeDb) ===" -ForegroundColor Cyan
    Reset-Database -Database $upgradeDb

    # Phase A: historical history up to 20261126.
    $wsEarly = New-MigrationWorkspace -Label "early" -Exclude @(
        $repairMigration, "20261128_phase5_idempotency",
        "20261202174517_add_sales_returns", "20261203120000_add_hr_attendance_leave"
    )
    Invoke-MigrateDeploy -SchemaPath (Join-Path $wsEarly "schema.prisma") -Database $upgradeDb | Out-Null
    $statsEarly = Get-MigrationStats -Database $upgradeDb
    Assert-Equal -Label "historical base applied" -Expected 12 -Actual $statsEarly.Applied

    # Simulate the out-of-band tables that historical upgraded databases had.
    Invoke-PsqlFile -Database $upgradeDb -File (Join-Path $repoRoot "prisma\migrations\$repairMigration\migration.sql")

    # Phase B: the rest of the historical history (repair migration absent).
    $wsPartial = New-MigrationWorkspace -Label "partial" -Exclude @($repairMigration)
    Invoke-MigrateDeploy -SchemaPath (Join-Path $wsPartial "schema.prisma") -Database $upgradeDb | Out-Null
    $statsPartial = Get-MigrationStats -Database $upgradeDb
    Assert-Equal -Label "upgraded history applied" -Expected 15 -Actual $statsPartial.Applied
    Assert-Equal -Label "repair not yet applied" -Expected 0 -Actual (
        Invoke-Psql -Database $upgradeDb -Sql "SELECT count(*) FROM ""_prisma_migrations"" WHERE migration_name = '$repairMigration';"
    )

    # Phase C: deploy the real chain; the repair migration is a pending earlier migration.
    Invoke-MigrateDeploy -SchemaPath (Join-Path $repoRoot "prisma\schema.prisma") -Database $upgradeDb | Out-Null
    $statsFinal = Get-MigrationStats -Database $upgradeDb
    Assert-Equal -Label "upgrade applied migrations" -Expected 16 -Actual $statsFinal.Applied
    Assert-Equal -Label "upgrade unfinished migrations" -Expected 0 -Actual $statsFinal.Unfinished
    Assert-TargetTables -Database $upgradeDb

    Write-Host "=== Drift gate: FRESH schema vs prisma/schema.prisma ===" -ForegroundColor Cyan
    $env:DATABASE_URL = "postgresql://${PgUser}:${PgPassword}@${PgHost}:${PgPort}/${freshDb}?schema=public"
    $diffRun = Invoke-Native -FilePath "npx.cmd" -Arguments @(
        "prisma", "migrate", "diff",
        "--from-url", $env:DATABASE_URL,
        "--to-schema-datamodel", (Join-Path $repoRoot "prisma\schema.prisma"),
        "--script"
    )
    if ($diffRun.ExitCode -ne 0) {
        throw "prisma migrate diff failed: $($diffRun.Output)"
    }
    $diff = $diffRun.Output -split "`r?`n"
    $tableAlternation = ($targetTables | ForEach-Object { [regex]::Escape($_) }) -join '|'
    $drift = $diff | Select-String -Pattern "^((CREATE|ALTER) TABLE|CREATE (UNIQUE )?INDEX .+ ON) `"($tableAlternation)`""
    Assert-Equal -Label "residual drift statements for repaired tables" -Expected 0 -Actual @($drift).Count

    Write-Host "PASS migration chain verified on fresh and upgrade databases" -ForegroundColor Green
} catch {
    $failed = $true
    Write-Host "FAIL $($_.Exception.Message)" -ForegroundColor Red
} finally {
    if ($KeepDatabases) {
        Write-Host "Kept gate databases: $freshDb, $upgradeDb"
    } else {
        try {
            Invoke-Psql -Database "postgres" -Sql "DROP DATABASE IF EXISTS ""$freshDb"";" | Out-Null
            Invoke-Psql -Database "postgres" -Sql "DROP DATABASE IF EXISTS ""$upgradeDb"";" | Out-Null
        } catch {
            Write-Host "Warning: could not drop gate databases: $($_.Exception.Message)" -ForegroundColor Yellow
        }
    }
    foreach ($dir in $tempDirs) {
        if (Test-Path $dir) { Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue }
    }
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
    Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
    Pop-Location
}

if ($failed) { exit 1 } else { exit 0 }
