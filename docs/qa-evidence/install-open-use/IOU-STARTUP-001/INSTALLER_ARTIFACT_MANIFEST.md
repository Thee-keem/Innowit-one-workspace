# Installer Artifact Manifest

**Generated:** 2026-12-07  
**Source:** `npm run tauri:build` → `tauri build`  
**Head commit:** eb56b56d3b94a55b7de502fd0ad5659af57644e0  

## MSI Installer

| Property | Value |
|---|---|
| Filename | `Innowit One_1.0.0_x64_en-US.msi` |
| Long filename | `Innowit One_1.0.0_x64_en-US.msi` |
| Short name (8.3) | `INNOWI~1.MSI` |
| Directory | `src-tauri\target\release\bundle\msi\` |
| File size | 169,646,830 bytes (161.79 MiB) |
| SHA-256 hash | `64CA57B97A50DD11507DA99CE6B52199B19E2584D6AC3969F64E83B080456904` |
| Product name | Innowit One |
| Version | 1.0.0 |
| Identifier | `com.innowit.one` |
| Language | English (en-US) |
| Build command | `tauri build` (after `npm run build`) |
| Bundle targets | msi, nsis |

## NSIS Installer

| Property | Value |
|---|---|
| Filename | `Innowit One_1.0.0_x64-setup.exe` |
| Long filename | `Innowit One_1.0.0_x64-setup.exe` |
| Short name (8.3) | `INNOWI~1.EXE` |
| Directory | `src-tauri\target\release\bundle\nsis\` |
| File size | 105,500,418 bytes (100.61 MiB) |
| SHA-256 hash | `15B0367669A62A6B1859C9C8C76AB38CDF8A4825F056A35D3DC7792A3A57A46C` |
| Product name | Innowit One |
| Version | 1.0.0 |
| Identifier | `com.innowit.one` |
| Language | english (NSIS) |
| Build command | `tauri build` (after `npm run build`) |
| Bundle targets | msi, nsis |
| NSIS installer icon | `icons/icon.ico` |

## Payload Contents Verification

### PostgreSQL Runtime (bundled in installer)

| Component | Status | Details |
|---|---|---|
| `bin/` directory | ✅ Present | 71 executable files |
| `bin/` DLLs | ✅ Complete | 28 DLLs including `libintl-9.dll`, `libiconv-2.dll`, `libcrypto-3-x64.dll`, `libssl-3-x64.dll` |
| `lib/` directory | ✅ Present | 144 files / 119 DLLs (extension/plugin modules) |
| `share/` directory | ✅ Present | 1587+ files |
| `share/timezone/` | ✅ Complete | 50+ timezone data files |
| Key share files | ✅ Present | `postgres.bki`, `postgresql.conf.sample`, `errcodes.txt`, `snowball_create.sql` |
| `initdb.exe --version` | ✅ Pass | PostgreSQL 16.4 |
| `postgres.exe --version` | ✅ Pass | PostgreSQL 16.4 |
| `initdb` smoke test | ✅ Pass | PG_VERSION=16 |

### Tauri Plugins (from tauri.conf.json)

| Plugin | Config | Contract |
|---|---|---|
| `fs` | `{ scopeDroppedPaths: true }` | ✅ Valid (tauri-plugin-fs 2.7.1) |
| `shell` | `{ open: true }` | ✅ Valid (tauri-plugin-shell 2.6.0) |
| `updater` | `{ endpoints: [...], pubkey: "" }` | ✅ Valid (tauri-plugin-updater 2.14.1) |
| (other plugins) | absent | ✅ Omitted (would panic startup) |

### Prisma Migrations (ordering verified)

| Migration | Position | Notes |
|---|---|---|
| `20261127_phase5_procurement_core` | Before idempotency | Creates GoodsReceiptNote, Shipment, ShipmentLine, ThreeWayMatch tables |
| `20261128_phase5_idempotency` | After procurement_core | Adds idempotency keys, composite FKs, triggers |
| Ordering | `20261127_phase5_procurement_core` < `20261128_phase5_idempotency` | ✅ Verified |

---

## Verification Gates Summary

| Gate | Status | Details |
|---|---|---|
| Tauri plugin config | PASS | 3 plugins: fs, shell, updater |
| PostgreSQL payload | PASS | Complete bin/lib/share, initdb smoke test passes |
| Prisma migrations | PASS | Fresh + upgrade paths, correct ordering, no drift |
| Installer build | PASS | MSI + NSIS regenerated from remediated source |
| Eight HTTP 400 defects | DEFERRED | Not modified, remain OPEN/DEFERRED/NOT WAIVED |
| Clean-machine UAT | BLOCKED | VirtualizationFirmwareEnabled = False on this host |
| Production DB access | COMPLIANT | Only isolated test databases (innowit_one_gate_*) used |
| Release authorization | NOT GRANTED | Separate gate after clean-machine UAT (`IOU-UAT-001`) |

---

## Installation Notes

- Installer payload contains complete PostgreSQL 16 portable runtime
- Application resolves PostgreSQL relative to installed executable (see `src-tauri/src/config.rs`)
- First-run initialization uses: `initdb.exe -D <data> -U postgres --auth=trust --encoding=UTF8 --locale=C` followed by `postgres.exe -D <data> -p <port> -h 127.0.0.1`
- Login (`POST /api/auth/login` + `GET /api/auth/me`) and `/health` / `/ready` endpoints verified `200 OK` against isolated local `innowit_one_local` database (port `54320`) from rebuilt NSIS payload (`installed-smoke.log`).
- Note: Earlier manifest entries (`139,789,128` B MSI / `87,678,453` B NSIS) reflected stale morning builds and were superseded by the 21:24 / 21:32 rebuild after `src-tauri/src/secrets.rs` remediation.
