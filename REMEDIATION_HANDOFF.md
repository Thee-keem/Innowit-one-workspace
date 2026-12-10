# Install-Open-Use & IOU-STARTUP-001 Handoff (2026-12-07)

Antigravity confirms that its `IOU-STARTUP-001` verification, bounded remediation, installer rebuild, and local installed-app smoke gate are complete and explicitly yields control back to the user / OpenCode.

Repository: `C:/Users/thee-keem/Projects/Innowit-one-workspace`
Branch: `work/innowit-one-build`
HEAD: `eb56b56d3b94a55b7de502fd0ad5659af57644e0`
Working tree: dirty (uncommitted remediation changes; no commit or push performed)

Final IOU-STARTUP-001 summary:
- `IOU-STARTUP-DEF-001` (High): Reconciled stale morning installer hashes and replaced 0-byte `verify-migrations.log` with captured execution logs (`verify-migrations.log`, `verify-tauri-config.log`, `verify-postgresql-payload.log`, `tauri-build.log`, `installed-smoke.log`).
- `IOU-STARTUP-DEF-002` (Critical): Fixed Windows Credential Manager trailing NUL-byte bug in `src-tauri/src/secrets.rs` (`set_secret` / `get_secret`), which caused `run_migrations()` `Command::env("DATABASE_URL", ...)` to fail silently in release mode.
- `IOU-STARTUP-DEF-003` (Low): Added `PATH` scrubbing to `scripts/verify-postgresql-payload.ps1` around `initdb.exe` / `postgres.exe` execution.
- Rebuilt installers (`npm run tauri:build`, exit `0`):
  - MSI: `Innowit One_1.0.0_x64_en-US.msi` (`169,646,830` B, SHA-256 `64CA57B97A50DD11507DA99CE6B52199B19E2584D6AC3969F64E83B080456904`)
  - NSIS: `Innowit One_1.0.0_x64-setup.exe` (`105,500,418` B, SHA-256 `15B0367669A62A6B1859C9C8C76AB38CDF8A4825F056A35D3DC7792A3A57A46C`)
- Local installed-app smoke gate (`installed-smoke.log`): Cold-start `initdb`, PostgreSQL 16.4 on `127.0.0.1:54320` (`innowit_one_local`), 16 applied Prisma migrations, `GET /health` (`200 OK`), `GET /ready` (`200 OK`, `"database":"connected"`), and `POST /api/auth/login` + `GET /api/auth/me` (`200 OK`).

Production DB guarantee: `innowit_one` was never connected, queried, migrated, written, or reset.
Eight HTTP 400 query-validation defects remain OPEN / DEFERRED / NOT WAIVED.
Clean-machine UAT (`IOU-UAT-001`) remains BLOCKED (`VirtualizationFirmwareEnabled = False`).
Release authorization remains NOT GRANTED.

Report: `docs/qa-evidence/install-open-use/ANTIGRAVITY_IOU_STARTUP_001_VERIFICATION_REPORT.md`
