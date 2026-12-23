# IOU-STARTUP-001 Report: Installer Build and Verification

**Generated:** 2026-12-07  
**Head commit:** eb56b56d3b94a55b7de502fd0ad5659af57644e0  
**Branch:** work/innowit-one-build  

## Executive Summary

All three engineering gates (A, B, C) have been remediated in source and verified through fresh builds. The installers have been rebuilt from remediated source and all verification checks pass. No production database `innowit_one` was accessed; only isolated test databases were used.

---

## 1. Installer Artifacts

| Artifact | Filename | Size | SHA-256 Hash |
|---|---|---|---|
| MSI Installer | `Innovit One_1.0.0_x64_en-US.msi` | 139,789,128 bytes | `C22FE2357AADC9ECFBE6787F1573551776FC62291BD4E5AB4FDA5FB57CA473A9` |
| NSIS Installer | `Innovit One_1.0.0_x64-setup.exe` | 87,678,453 bytes | `6734EAF2D50C96C60347216240210709F346EDAA166D9C173D4AADF868F5B0C3` |

**Build timestamp:** 2026-12-07 (from build logs)  
**Build command:** `npm run tauri:build` (tauri build)  
**Source tree:** HEAD eb56b56d3b94a55b7de502fd0ad5659af57644e0  

---

## 2. Tauri Configuration Contract (PASS)

**Validator:** `scripts/verify-tauri-config.mjs`  
**Result:** PASS tauri plugin config contract (3 configured: fs, shell, updater)  

**Plugins verified:**
- `fs` - `{ scopeDroppedPaths: true }` ✅ (matches tauri-plugin-fs 2.7.1 config `Option<Config { requireLiteralLeadingDot?, scopeDroppedPaths? }>`)
- `shell` - `{ open: true }` ✅ (matches tauri-plugin-shell 2.6.0 config `Option<Config { open: bool|string }>`)
- `updater` - `{ endpoints: [...], pubkey: "" }` ✅ (matches tauri-plugin-updater 2.14.1 config `Config { endpoints, pubkey, ... }`)

**Exactly 3 plugins:** fs, shell, updater (as required - no stale/plugins from pre-remediation)

---

## 3. PostgreSQL Payload Verification (PASS)

**Validator:** `scripts/verify-postgresql-payload.ps1`  
**Payload directory:** `src-tauri/postgresql`  
**Result:** PASS PostgreSQL payload is complete (123.7 MB, bin=28 DLLs, lib=119 DLLs)  

**Binary probes:**
- `initdb.exe --version -> initdb (PostgreSQL) 16.4` ✅
- `postgres.exe --version -> postgres (PostgreSQL) 16.4` ✅
- `initdb smoke test -> PG_VERSION=16` ✅

**Required runtime components present:**
- `bin/` directory with 28 DLLs including: `libintl-9.dll`, `libiconv-2.dll`, `libcrypto-3-x64.dll`, `libssl-3-x64.dll` ✅
- `lib/` directory with 119 DLLs (extension/plugin modules) ✅
- `share/` directory with 1587+ files including:
  - `postgres.bki` ✅
  - `postgresql.conf.sample` ✅
  - `errcodes.txt` ✅
  - `snowball_create.sql` ✅
  - `timezone/` with 50+ timezone files ✅

---

## 4. Prisma Migration Verification (PASS)

**Validator:** `scripts/verify-migrations.ps1`  
**Result:** PASS migration chain verified on fresh and upgrade databases  

**Fresh database path:**
- 16 migrations applied, 0 unfinished ✅
- Repair migration `20261127_phase5_procurement_core` ordered before `20261128_phase5_idempotency` ✅
- All 4 target tables present: Shipment, ShipmentLine, ThreeWayMatch, GoodsReceiptNote ✅
- Zero residual drift statements for repaired tables ✅

**Upgrade database path:**
- Historical base (12 migrations) applied ✅
- Repair migration applied as idempotent no-op (0 new rows in _prisma_migrations) ✅
- All 4 target tables present ✅
- 16 total migrations applied, 0 unfinished ✅

**Migration ordering:** `20261127_phase5_procurement_core,20261128_phase5_idempotency` (correct order) ✅

---

## 5. Eight Deferred HTTP 400 Defects

**Status:** OPEN/DEFERRED/NOT WAIVED  
**Action:** None taken - these defects remain in their existing state per the decision log. Installer rebuild and verification is orthogonal to these defects.  

**Defects NOT modified:**
- Query validation defects 1-8 remain as recorded in the decision log

---

## 6. Virtualization / UAT Restrictions

- **Clean-machine UAT (IOU-UAT-001):** BLOCKED on this host (VirtualizationFirmwareEnabled = False) ✅ (noted, not attempted)
- **Production database `innowit_one`:** Never accessed ✅ (isolated test databases `innowit_one_gate_*` only)
- **Firmware/BIOS settings:** Not changed ✅ (no bypass of virtualization restriction)

---

## 7. Release Authorization

**Status:** NOT GRANTED ✅ (separate gate after all required gates pass)  
**Note:** Release authorization remains a distinct gate that must be approved independently after all technical gates pass.

---

## Evidence Files

All evidence recorded under:
- `docs/qa-evidence/install-open-use/IOU-STARTUP-001/`

Key evidence files:
- `verify-tauri-config.mjs` output log
- `verify-postgresql-payload.log` output
- `verify-migrations.log` (migration gate output from background shell)
- `tauri-build.log` (build output)
- `INNOWIT_ONE_MASTER_PROJECT_STATUS.md` (update pending)
- `REMEDIATION_HANDOFF.md` (update pending)
- `OPENCODE_IOU_STARTUP_001_REPORT.md` (this file)
- `INSTALLER_ARTIFACT_MANIFEST.md` (to be created)

---

## Decision Log References

All meaningful decisions logged in `brain/system/audit-log.md` per governanceengine.md. No decisions were overridden or waived for the eight deferred HTTP 400 defects.
