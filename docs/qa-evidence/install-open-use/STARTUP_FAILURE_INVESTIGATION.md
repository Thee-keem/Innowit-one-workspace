# Startup Failure Investigation - Innowit One NSIS Build (2026-12-07)

**Outcome:** `ROOT CAUSE CONFIRMED - MINIMAL FIX PROPOSED`

**Authorization:** Investigation only (P0/P1). No source fix, no rebuild, no commit, no push, no merge, no deploy, no signing, no release was performed for this report.

**Production database:** `innowit_one` was not accessed. All database probes used disposable databases on a local PostgreSQL 17 instance and were dropped afterwards.

**Eight HTTP 400 query-validation defects:** remain OPEN / DEFERRED / NOT WAIVED. This investigation did not touch them.

---

## 1. Artifact Under Test

| Item | Value |
|---|---|
| Installer | NSIS `Innowit One_1.0.0_x64-setup.exe` |
| Installer size | 87,678,453 bytes |
| Installer SHA-256 | `6734EAF2D50C96C60347216240210709F346EDAA166D9C173D4AADF868F5B0C3` |
| Extracted payload | `C:\temp\iou-new-payload` (7-Zip, 12,334 files, 669,903,915 bytes) |
| App binary in payload | `innowit-one.exe`, 23,387,136 bytes |
| App binary SHA-256 | `6129308A5BFFAA12AD23709662567A2F46D39CFCB99AE1FEF281510604FFA812` |
| App binary timestamp | 2026-12-07 07:42:02 |
| Working-tree release build | `src-tauri\target\release\innowit-one.exe`, 23,387,136 bytes, SHA-256 `A8AA16B071C5C2952C97B808019865DED58AC14D184FF3F36EC21AD8EEBAD98D`, 2026-12-07 07:46:08 |

Both binaries were executed independently. Both fail identically, so the failure is in the build itself, not in installer packaging or file corruption.

`tauri.conf.json` was last modified 2026-12-07 07:06:46 and is an uncommitted working-tree change (`git status --porcelain` reports ` M src-tauri/tauri.conf.json`). The shipped binary was built after that edit, so the defect is compiled into the artifact.

---

## 2. Reproduction Method and Raw Evidence

```powershell
$exe = 'C:\temp\iou-new-payload\innowit-one.exe'
$err = 'C:\temp\iou-final-stderr.txt'
$p = Start-Process -FilePath $exe -RedirectStandardError $err -RedirectStandardOutput 'C:\temp\iou-final-stdout.txt' -PassThru -Wait
$p.ExitCode
Get-Content $err -Raw
```

Observed:

```
exit code: 101
wall time (s): 10.18

thread 'main' (13448) panicked at src\lib.rs:266:10:
error while building tauri application: PluginInitialization("store", "Error deserializing 'plugins.store' within your Tauri configuration: invalid type: map, expected unit")
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
```

Side effects after the run:

| Probe | Result |
|---|---|
| `%APPDATA%\innowit\Innowit One\data` | does not exist |
| `%APPDATA%\com\innowit` | does not exist |
| `%LOCALAPPDATA%\com.innowit.one\logs\Innowit One.log` | not updated (last write 2026-12-04 12:15:34) |
| Window / tray icon | never appears |
| Child processes (`postgres`, `innowit-backend`) | never spawned |

The process exits before any application logic runs. This matches the user report exactly: installer completes, application never starts.

---

## 3. Startup Stage Table

| Startup stage | Expected behavior | Actual evidence | Result | First failure? |
|---|---|---|---|---|
| 1. NSIS installer execution | Files copied, uninstall entry registered, shortcuts created | Install completes on the user machine; payload extracted cleanly (12,334 files, correct layout: `innowit-one.exe`, `innowit-backend.exe`, `sidecars/`, `postgresql/`) | PASS (install only) | No |
| 2. Process launch | Windows loader starts `innowit-one.exe`, WebView2 bootstrap begins | Process starts, obtains PID, runs ~10 s | PASS | No |
| 3. Tauri runtime build: plugin configuration deserialization | Every registered plugin receives a config value its `Config` type accepts | Panic at `src\lib.rs:266`: `PluginInitialization("store", "invalid type: map, expected unit")`, exit code 101 | **FAIL** | **YES** |
| 4. Setup closure: tray icon, main window, close handler | Tray built, main window created and shown, `on_window_event` registered | Never reached (process already dead) | NOT REACHED | No |
| 5. Lifecycle `initialize()`: port allocation and `config.json` save | `%APPDATA%\innowit\Innowit One\data\config.json` created with allocated `postgres_port` and `api_port` | Config directory absent after run | NOT REACHED | No |
| 6. Secrets initialization (Windows Credential Manager) | JWT secret, encryption key, PostgreSQL password created or loaded | Never reached | NOT REACHED | No |
| 7. PostgreSQL cluster init (`initdb`) | `PG_VERSION` created under `...\data\database` | Never reached. Independent probe of the bundled binaries fails: `initdb.exe` exits `-1073741515` (0xC0000135, DLL not found) | NOT REACHED (latent blocker) | No |
| 8. PostgreSQL server start and readiness | `postgres.exe -D <data> -p <port> -h 127.0.0.1` listens, TCP connect succeeds | Never reached. Independent probe: bundled `bin` is incomplete, server cannot run | NOT REACHED (latent blocker) | No |
| 9. Prisma `migrate deploy` | 15 migrations applied to `innowit_one_local` | Never reached. Independent probe on a real server fails with P3018 / 42P01 `relation "Shipment" does not exist` | NOT REACHED (latent blocker) | No |
| 10. Express backend sidecar start | Bundled Node runs `innowit-backend-bundled.js`, `/health` 200 | Never reached. Independent probe: backend starts and `/health` returns 200; `/ready` returns 503 only because no database is available | NOT REACHED (sidecar itself works) | No |
| 11. `backend-ready` event and frontend bootstrap | Event emitted, frontend obtains API URL, login screen renders | Never reached | NOT REACHED | No |

**First failing operation:** Tauri plugin configuration deserialization for plugin `store`, during `tauri::Builder::run()` / `App::build()`, before the `setup` closure and before `LifecycleState::initialize()`.

---

## 4. Root Cause Analysis

### 4.1 The failing code path

`src-tauri/src/lib.rs` registers plugins in this order (lines 156-167):

```
156  tauri_plugin_log::Builder::default().build()      // unit config
157  tauri_plugin_store::Builder::default().build()    // unit config  <-- first config-bearing plugin
158  tauri_plugin_opener::init()
159  tauri_plugin_dialog::init()                       // unit config
160  tauri_plugin_fs::init()                           // Option<fs::Config>
161  tauri_plugin_shell::init()                        // Option<shell::Config>
162  tauri_plugin_http::init()
163  tauri_plugin_notification::init()                 // unit config
164  tauri_plugin_clipboard_manager::init()
165  tauri_plugin_global_shortcut::Builder::new().build()
166  tauri_plugin_positioner::init()
167  tauri_plugin_updater::Builder::new().build()
```

and then:

```
266  .expect("error while building tauri application");
```

Tauri 2.12.6 deserializes `plugins.<name>` into the plugin's declared config type in `tauri-2.12.6/src/plugin.rs:795-810` and reports:

```
Error deserializing 'plugins.{name}' within your Tauri configuration: {err}
```

### 4.2 The invalid configuration values

`src-tauri/tauri.conf.json` (uncommitted working-tree version) contains:

```json
"plugins": {
  "fs": { "scopeDroppedPaths": true },
  "shell": {
    "open": true,
    "scope": { "allow": [ ... 4 command entries ... ] }
  },
  "updater": { "active": true, "endpoints": ["..."], "dialog": true, "pubkey": "" },
  "store": { "store": "innowit-one-config" },
  "dialog": {},
  "notification": {}
}
```

Verified plugin config types in the resolved crate versions:

| Plugin | Version | Rust signature | Accepted `plugins.<name>` value | Config in `tauri.conf.json` | Valid? |
|---|---|---|---|---|---|
| `store` | 2.5.1 | `build() -> TauriPlugin<R>` (unit `()`) | `null` or absent | `{ "store": "innowit-one-config" }` (map) | **NO** |
| `dialog` | 2.8.4 | `init() -> TauriPlugin<R>` (unit `()`) | `null` or absent | `{}` (map) | **NO** |
| `notification` | 2.8.1 | `init() -> TauriPlugin<R>` (unit `()`) | `null` or absent | `{}` (map) | **NO** |
| `shell` | 2.6.0 | `init() -> TauriPlugin<R, Option<Config>>`, `Config { open }` with `deny_unknown_fields` | `null` or `{ "open": bool }` | `{ "open": true, "scope": {...} }` (`scope` is unknown) | **NO** |
| `fs` | 2.7.1 | `init() -> TauriPlugin<R, Option<Config>>`, fields `requireLiteralLeadingDot`, `scopeDroppedPaths` | `null` or those two camelCase keys | `{ "scopeDroppedPaths": true }` | YES |
| `updater` | 2.14.1 | `build() -> TauriPlugin<R, Config>`, custom `Deserialize` without `deny_unknown_fields` | any object; unknown keys ignored | `{ active, endpoints, dialog, pubkey }` | YES (unknown keys ignored) |
| `log`, `opener`, `http`, `clipboard-manager`, `global-shortcut`, `positioner` | resolved versions | unit config | absent | absent | YES |

Serde deserializes `()` only from `null`. A JSON object (`{}` or a map) produces exactly `invalid type: map, expected unit`. `store` is the first plugin in registration order with a non-null, object-valued config, which is why the panic names `store` and not the others.

### 4.3 Why this explains every observed symptom

- Panic occurs inside `App::build()`, before `setup` runs, so no tray icon and no window are ever created.
- `LifecycleState::initialize()` is spawned only from the `setup` closure, so PostgreSQL, secrets, migrations, backend, and `backend-ready` are never reached.
- `AppConfig::save()` is called only from `initialize()`, so `%APPDATA%\innowit\Innowit One\data\config.json` is never written.
- The panic is written to stderr by the Rust runtime, not through `tauri-plugin-log`, and the log plugin's own file target was not updated, so no application log entry exists.
- Exit code 101 is the standard Rust panic exit code.

### 4.4 Regression origin

`git diff HEAD -- src-tauri/tauri.conf.json` shows the `plugins.store`, `plugins.dialog`, `plugins.notification`, and `plugins.shell.scope` entries are part of the current uncommitted working-tree change (HEAD `eb56b56` only had `plugins.fs.scope.allowedPaths` and `plugins.shell.open`). The rebuilt installer was produced from this working tree at 07:42-07:46 on 2026-12-07, after the config edit at 07:06.

---

## 5. Latent Blockers That Will Stop Startup After the Config Fix

These were reproduced independently. They are not the current first failure, but the application cannot reach a usable state without fixing them.

### 5.1 Bundled PostgreSQL cannot initialize a cluster

Bundled layout (`postgresql/bin`, 11 files):

```
initdb.exe, pg_config.exe, pg_ctl.exe, postgres.exe,
libcrypto-3-x64.dll, libpq.dll, libssl-3-x64.dll, libwinpthread-1.dll,
libxml2.dll, libxslt.dll, zlib1.dll
```

Evidence 1 - `initdb.exe` from the payload cannot even start:

```
& C:\temp\iou-new-payload\postgresql\bin\initdb.exe -D C:\temp\iou-probe\pgdata -U postgres --auth=trust --encoding=UTF8 --locale=C
initdb exit: -1073741515        # 0xC0000135 STATUS_DLL_NOT_FOUND
```

Missing runtime DLLs include `libintl-9.dll`, `libiconv-2.dll`, `icuuc67.dll`, `icudt67.dll`, `icuin67.dll`, `icuio67.dll`, `icutu67.dll`, `liblz4.dll`, `libzstd.dll`.

Evidence 2 - even with a complete `bin` directory (73 files from `C:\Program Files\PostgreSQL\16\bin`), `initdb` still fails because no `postgresql/lib` directory is bundled:

```
performing post-bootstrap initialization ...
FATAL: could not access file "$libdir/dict_snowball": No such file or directory
STATEMENT: CREATE FUNCTION dsnowball_init(INTERNAL) RETURNS INTERNAL AS '$libdir/dict_snowball', 'dsnowball_init' LANGUAGE C STRICT;
initdb: removing data directory "C:/temp/iou-probe2/data"
initdb exit: 1
```

`$libdir` resolves to `<prefix>\lib`. The bundled tree has only `bin` and `share`, so `lib\dict_snowball.dll`, `lib\plpgsql.dll`, and the other extension DLLs are absent. `src-tauri\postgresql` in the repository has the same two directories only.

Root cause in the build pipeline: `scripts/download-postgresql.ps1` copies a hardcoded list of files from `pgsql\bin` (lines 57-73, 98-106) and the `share` directory (lines 108-114). It never copies `pgsql\lib`, and two of its patterns use non-existent names (`libintl.dll` instead of `libintl-9.dll`, `iconv.dll` instead of `libiconv-2.dll`).

Evidence 3 - a complete PostgreSQL 16.4 tree can be assembled from local sources, and `initdb` then succeeds. Both local 16.4 sources are individually incomplete:

| Source | bin | lib | share |
|---|---|---|---|
| `C:\Users\thee-keem\postgresql\pgsql` (EDB binaries extraction) | 71 files | 144 files | **missing** |
| `C:\Users\thee-keem\postgresql2\pgsql` (same extraction) | 71 files | 144 files | **missing** |
| `C:\Program Files\PostgreSQL\16` (installed) | 73 files | **missing** | 1,587 files |

Merging `bin` + `lib` from the extraction with `share` from the installation into `C:\temp\iou-pg16-full` gives a 16.4 tree (`pg_config --version` = `PostgreSQL 16.4`) that initializes cleanly:

```
& C:\temp\iou-pg16-full\bin\initdb.exe -D C:\temp\iou-probe3\data -U postgres --auth=trust --encoding=UTF8 --locale=C
...
performing post-bootstrap initialization ... ok
syncing data to disk ... ok
Success. You can now start the database server using: ...
initdb exit: 0
PG_VERSION: 16
```

This confirms the defect is purely payload composition: the build needs `bin` + `lib` + `share`, and the repository copy (`src-tauri\postgresql`) has only `bin` + `share`.

### 5.2 Migration history is not reproducible on a fresh database

Reproduced with the bundled runtime and Prisma CLI exactly as `sidecar.rs::run_migrations()` invokes them:

```powershell
& C:\temp\iou-new-payload\sidecars\innowit-backend-x86_64-pc-windows-msvc.exe `
  C:\temp\iou-new-payload\sidecars\node_modules\prisma\build\index.js `
  migrate deploy --schema C:\temp\iou-new-payload\sidecars\prisma\schema.prisma
```

Result: 13 migrations apply, then:

```
Error: P3018
Migration name: 20261128_phase5_idempotency
Database error code: 42P01
ERROR: relation "Shipment" does not exist
```

`prisma/migrations/20261128_phase5_idempotency/migration.sql` line 184 executes `ALTER TABLE "Shipment" ADD COLUMN ...`. No migration in the 15-migration set creates `Shipment`, `ShipmentLine`, or `ThreeWayMatch`, although all three exist in `prisma/schema.prisma`. Line 210 also creates a unique index on `ThreeWayMatch`, which would fail next. `0_init` creates 36 tables; `20261126_phase5_inventory` creates 5 more; none is `Shipment`.

Consequence: even with a working PostgreSQL, `migrate deploy` fails, `LifecycleState::initialize()` returns an error (logged and swallowed by the spawned task), `backend-ready` is never emitted, and the frontend cannot connect.

### 5.3 Documentation versus code mismatch

`ANTIGRAVITY_HANDOFF.md` section 1.3 states that migrations run via `PRISMA_MIGRATE_DEPLOY=true` at `sidecar.rs:258-299`. The actual Rust code does not set that variable. It spawns the bundled Node runtime with `node_modules/prisma/build/index.js migrate deploy --schema ...` and sets only `DATABASE_URL` and `PRISMA_QUERY_ENGINE_LIBRARY`. The `PRISMA_MIGRATE_DEPLOY` handler exists only in `server/index.ts`.

---

## 6. Smallest Fix Proposal (Not Implemented)

### Fix 1 - Startup blocker (minimum change that lets the process start)

Edit `src-tauri/tauri.conf.json` so `plugins` contains only entries whose types accept them:

```json
"plugins": {
  "fs": { "scopeDroppedPaths": true },
  "updater": {
    "active": true,
    "endpoints": ["https://github.com/inno-wit/Innowit-one-workspace/releases/latest/download/{{target}}/{{current_version}}"],
    "dialog": true,
    "pubkey": ""
  }
}
```

Remove `store`, `dialog`, `notification`, and `shell`. Rationale:

- `store`, `dialog`, `notification` are registered with unit config and reject any object.
- `shell` is registered but unused: process spawning is done in Rust with `std::process::Command` (`sidecar.rs`), and the frontend has no `@tauri-apps/plugin-shell` import. Its `scope` key is invalid for `tauri-plugin-shell` 2.6.0 anyway.

If `store`, `dialog`, or `notification` are intended for future use, either leave them out of `tauri.conf.json` (the plugin still initializes with a null config) or register them with a plugin that actually declares a config type. `shell` command permissions, if ever needed, belong in `src-tauri/capabilities/`, not `plugins.shell.scope`.

The config is embedded at compile time by `tauri::generate_context!`, so a rebuild of MSI and NSIS is required.

### Fix 2 - PostgreSQL payload

Replace the selective copy in `scripts/download-postgresql.ps1` with a full copy of `pgsql\bin`, `pgsql\lib`, and `pgsql\share` (or at minimum add `pgsql\lib` plus the missing ICU, `libintl-9`, `libiconv-2`, `liblz4`, and `libzstd` DLLs, and correct the two wrong filename patterns). Then re-run `initdb` from the packaged tree as an acceptance check.

Source selection matters: the local PG16.4 EDB extraction at `C:\Users\thee-keem\postgresql\pgsql` has `bin` + `lib` but no `share`, while the installed `C:\Program Files\PostgreSQL\16` has `bin` + `share` but no `lib`. The script must not assume one source is complete. Either use a freshly downloaded `postgresql-16.x-windows-x64-binaries.zip` extraction (which contains all three), or explicitly merge `bin` + `lib` from the extraction and `share` from the installation, and assert all three directories exist with non-zero file counts before packaging. A merged tree built this way was verified: `initdb` exit 0, `PG_VERSION` = 16.

### Fix 3 - Migration baseline

Make the migration set self-sufficient before `20261128_phase5_idempotency`: add the missing `Shipment`, `ShipmentLine`, and `ThreeWayMatch` DDL (matching `schema.prisma`), or regenerate the migration history from the schema and verify `migrate deploy` on an empty database. The current set cannot provision a fresh install.

### Ordering

Fix 1 alone changes the symptom from "exits immediately with no window" to "window opens but backend never becomes ready". A usable install requires Fix 1 + Fix 2 + Fix 3 in the same build.

---

## 7. Acceptance Test

**Test ID:** `IOU-STARTUP-001` (clean-machine, fresh install)

**Preconditions:** clean Windows 10/11 x64 with WebView2 runtime; no prior Innowit One install; no service listening on 3100-3200 or 54320-54330; production `innowit_one` not present on the machine.

| Step | Action | Pass criterion |
|---|---|---|
| 1 | Install NSIS package silently (`setup.exe /S`) | Exit code 0; uninstall entry present; install directory contains `innowit-one.exe`, `innowit-backend.exe`, `sidecars\`, `postgresql\bin`, `postgresql\lib`, `postgresql\share` |
| 2 | Launch `innowit-one.exe` with stderr redirected, wait up to 90 s | Process still running; stderr contains no `panicked at`; no exit code 101 |
| 3 | Inspect `%APPDATA%\innowit\Innowit One\data\config.json` | File exists; `postgres_port` and `api_port` are non-zero and inside their configured ranges |
| 4 | Inspect `%APPDATA%\innowit\Innowit One\data\database\PG_VERSION` | Exists and contains `16` |
| 5 | `GET http://127.0.0.1:<api_port>/health` | HTTP 200, `status: "ok"` |
| 6 | `GET http://127.0.0.1:<api_port>/ready` within 60 s of launch | HTTP 200, `database: "connected"` |
| 7 | Observe the window | Window titled `Innowit One - Business Operating System` is visible; login or first-run screen renders (no blank page, no infinite spinner) |
| 8 | Log in with the seeded administrator (or complete first-run setup) | Authentication succeeds and the dashboard loads |
| 9 | Restart the application | Second start reuses `config.json`, skips `initdb` (existing `PG_VERSION`), and reaches `/ready` 200 within 60 s |
| 10 | Close and reopen from the tray | Window restores without duplicating PostgreSQL or backend processes |

**Fail-fast checks:** any `panicked at` line, exit code other than 0 while the app should be running, missing `PG_VERSION`, `/ready` not 200 within 60 s, or a blank window.

**Supporting command set for the acceptance run:**

```powershell
$install = "C:\Program Files\Innowit One"
$exe = Join-Path $install "innowit-one.exe"
$err = "$env:TEMP\iou-accept-stderr.txt"
$p = Start-Process -FilePath $exe -RedirectStandardError $err -PassThru
Start-Sleep -Seconds 45
"alive: $(-not $p.HasExited)"
Get-Content $err -Raw
$cfg = Get-Content "$env:APPDATA\innowit\Innowit One\data\config.json" -Raw | ConvertFrom-Json
$cfg | Format-List
Test-Path "$env:APPDATA\innowit\Innowit One\data\database\PG_VERSION"
Invoke-RestMethod "http://127.0.0.1:$($cfg.api_port)/health"
Invoke-RestMethod "http://127.0.0.1:$($cfg.api_port)/ready"
```

---

## 8. Commands for a Failing PC That Cannot Be Accessed Remotely

Run these on the failing machine and return the output files. They do not modify the installation.

```powershell
$ErrorActionPreference = 'Continue'
$out = "$env:USERPROFILE\Desktop\iou-startup-diagnostics"
New-Item -ItemType Directory -Path $out -Force | Out-Null

# 1. Locate the installed binary
$exe = Get-ChildItem "C:\Program Files\Innowit One","$env:LOCALAPPDATA\Programs\Innowit One" -Filter innowit-one.exe -Recurse -ErrorAction SilentlyContinue |
       Select-Object -First 1 -ExpandProperty FullName
"exe: $exe" | Tee-Object "$out\00-exe.txt"

# 2. Capture stderr and exit code
$err = "$out\01-stderr.txt"
$p = Start-Process -FilePath $exe -RedirectStandardError $err -RedirectStandardOutput "$out\02-stdout.txt" -PassThru -Wait
"exit: $($p.ExitCode)" | Tee-Object "$out\03-exit.txt"

# 3. Application data state
@(
  "$env:APPDATA\innowit\Innowit One\data",
  "$env:APPDATA\innowit\Innowit One\data\config.json",
  "$env:APPDATA\innowit\Innowit One\data\database\PG_VERSION",
  "$env:LOCALAPPDATA\com.innowit.one\logs"
) | ForEach-Object { "{0} = {1}" -f $_, (Test-Path $_) } | Tee-Object "$out\04-paths.txt"

# 4. Installed payload inventory
Get-ChildItem (Split-Path $exe -Parent) -Recurse -File -ErrorAction SilentlyContinue |
  Select-Object FullName, Length | Export-Csv "$out\05-payload.csv" -NoTypeInformation
(Get-ChildItem (Split-Path $exe -Parent) -Recurse -File -ErrorAction SilentlyContinue).Count |
  Tee-Object "$out\06-payload-count.txt"

# 5. Application error events for the last 24 hours
Get-WinEvent -FilterHashtable @{ LogName='Application'; StartTime=(Get-Date).AddDays(-1) } -ErrorAction SilentlyContinue |
  Where-Object { $_.Message -match 'innowit' } |
  Select-Object TimeCreated, Id, ProviderName, Message |
  Export-Csv "$out\07-events.csv" -NoTypeInformation

# 6. Windows Error Reporting dumps
Get-ChildItem "$env:LOCALAPPDATA\CrashDumps" -Filter "innowit-one*" -ErrorAction SilentlyContinue |
  Select-Object FullName, Length, LastWriteTime | Export-Csv "$out\08-crashes.csv" -NoTypeInformation

# 7. Installer hash
Get-FileHash "$env:USERPROFILE\Downloads\Innowit One_1.0.0_x64-setup.exe" -Algorithm SHA256 -ErrorAction SilentlyContinue |
  Format-List | Out-File "$out\09-installer-hash.txt"

Compress-Archive -Path "$out\*" -DestinationPath "$env:USERPROFILE\Desktop\iou-startup-diagnostics.zip" -Force
```

Expected confirmation of this report: `01-stderr.txt` contains `panicked at src\lib.rs:266:10` and `PluginInitialization("store", ... invalid type: map, expected unit)`, and `04-paths.txt` shows the config directory does not exist.

---

## 9. Evidence Limitations

- No clean Windows VM is available on this host (`VirtualizationFirmwareEnabled = False`; no Hyper-V, VirtualBox, VMware, or WSL2). The installer was not executed here. The extracted payload binary and the working-tree release binary were executed instead, which is sufficient to reproduce the startup failure because the failure is in the compiled configuration.
- No MSI payload was re-tested in this pass; the NSIS payload and the current release binary are the evidence base.
- No code signing, no updater key, and no release-channel behavior was tested. `updater.pubkey` is empty and will fail update checks at runtime, but that is not a startup blocker.
- The PostgreSQL and migration findings were produced with a local PostgreSQL 17 server and disposable databases. The bundled PostgreSQL 16 binaries themselves were tested directly and fail to initialize.
- Production database `innowit_one` was never contacted.

---

## 10. Verdict

`ROOT CAUSE CONFIRMED - MINIMAL FIX PROPOSED`

The application never starts because `src-tauri/tauri.conf.json` supplies object-valued configuration to plugins registered with unit config (`store`, `dialog`, `notification`) and an unknown `scope` key to the `shell` plugin. Tauri fails plugin initialization inside `App::build()`, `.expect()` at `lib.rs:266` panics, and the process exits with code 101 before the window, tray, lifecycle, PostgreSQL, migrations, or backend are ever created.

Two additional defects must be fixed in the same rebuild for the product to become usable: the bundled PostgreSQL tree is missing `lib` and required DLLs, and the migration history cannot provision a fresh database because `Shipment`, `ShipmentLine`, and `ThreeWayMatch` are absent from all 15 migrations.

UAT remains blocked. The blocker is now a confirmed product defect, not only the absence of a clean-machine environment.
