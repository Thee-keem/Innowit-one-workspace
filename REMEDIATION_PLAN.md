# Install-Open-Use Packaging Remediation - Execution Plan

## Baseline Record (2026-12-07)
- **Branch:** work/innowit-one-build
- **HEAD:** eb56b56d3b94a55b7de502fd0ad5659af57644e0
- **Working tree:** 9 modified tracked, ~1,472 untracked (preserved)
- **MSI SHA-256:** 4523C761BDA407C03CB23207996EDAB293CBB5729684D11FB04BAE654C8478A4
- **NSIS SHA-256:** 3945E7F84461A4FAC41E8D1C22FC99477E4AC74C171A87834ED3CED03DBB5E09
- **Backend sidecar SHA-256:** 14319838B3F355E0398C13569A90270BCE4FC68F25189F58C59B03DADAE0E6D5 (identical to node.exe)
- **Preservation manifest:** Created

## Defect Remediation Priority Order

### BLOCKER - IOU-PKG-001: Genuine Backend Executable
**Current:** `scripts/build-sea.mjs` copies `node.exe` but never injects SEA blob
**Fix:** Implement true Node.js SEA injection using `postject` or fallback to bundled-runtime layout
**Decision needed:** True SEA vs bundled-runtime layout

### BLOCKER - IOU-PKG-002: Correct Sidecar Naming
**Current:** `tauri.conf.json` has `"externalBin": ["sidecars/innowit-backend.exe"]` → Tauri appends `.exe` → `innowit-backend.exe.exe`
**Fix:** Change to `"externalBin": ["sidecars/innowit-backend"]` and rename file to `innowit-backend-x86_64-pc-windows-msvc.exe`

### BLOCKER - IOU-PKG-003: Offline Migration Runner
**Current:** `sidecar.rs` expects `prisma-migrate.exe` in sidecars dir, but none exists
**Fix:** Bundle `prisma migrate deploy` capability - either as separate sidecar or integrated into backend

### CRITICAL - IOU-SEC-001: Secret Boundary
**Current:** `get_backend_config` Tauri command returns `database_url`, `jwt_secret`, `encryption_key` to webview
**Fix:** Return only `{ apiUrl, wsUrl }` to frontend; secrets stay in Rust/backend env only

### BLOCKER - IOU-FE-001: CSP Fix
**Current:** `connect-src 'self'` blocks loopback API/WebSocket
**Fix:** `connect-src 'self' http://127.0.0.1:* ws://127.0.0.1:*` (scoped to 3100-3200)

### MAJOR - IOU-BE-001: Recoverable PostgreSQL initdb
**Current:** `initdb` runs whenever `first_run_completed == false`; no `PG_VERSION` probe
**Fix:** Check for existing cluster via `PG_VERSION` before initdb; handle partial initialization

### MAJOR - IOU-BE-002: Dynamic Port Allocation
**Current:** `AppConfig::default()` sets `postgres_port: 54321`, `api_port: 3101` → allocation never runs
**Fix:** Default to 0 for both ports; allocation runs on every startup with collision retry

### MINOR - IOU-BE-003: postgres -k "" on Windows
**Current:** Passes `-k ""` which is Unix-only
**Fix:** Remove `-k` arg on Windows

### MINOR - IOU-UPD-001: Code Signing Release Gate
**Current:** Updater active with empty pubkey; artifacts unsigned
**Fix:** Document as separate authorized release gate; no signing in this milestone

## Implementation Strategy

### Phase 1: Backend Packaging (True SEA)
1. Install `postject` for SEA injection
2. Update `scripts/build-sea.mjs` to properly inject SEA blob
3. Include Prisma query engine as resource
4. Set `PRISMA_QUERY_ENGINE_LIBRARY` environment variable
5. Verify the resulting executable starts HTTP server and serves `/ready`

### Phase 2: Sidecar Naming & Tauri Config
1. Update `tauri.conf.json` externalBin entry
2. Rename sidecar file appropriately
3. Update `config.rs::sidecars_dir()` to match

### Phase 3: Migration Runner
1. Option A: Bundle `prisma migrate deploy` in backend sidecar (run via env flag)
2. Option B: Create separate `prisma-migrate.exe` sidecar
3. Update `sidecar.rs::run_migrations()` to use bundled approach

### Phase 4: Secret Boundary
1. Modify `get_backend_config` command to return only `{ apiUrl, wsUrl }`
2. Update `LifecycleState::get_backend_config()` and `SidecarManager::get_backend_config()`
3. Add regression test

### Phase 5: CSP Fix
1. Update `tauri.conf.json` CSP connect-src
2. Verify frontend API/WebSocket connectivity

### Phase 6: PostgreSQL Initialization & Port Allocation
1. Add `PG_VERSION` check in `init_postgres_cluster()`
2. Change default ports to 0 in `AppConfig::default()`
3. Add collision retry logic in `PortAllocator`
4. Remove `-k ""` on Windows

### Phase 7: Rebuild & Verify
1. Run `npm run backend:bundle` 
2. Run `npm run tauri:build`
3. Verify MSI and NSIS payloads
4. Record hashes and contents

## Decision: Backend Packaging Approach

**Chosen: True SEA with postject**
- Node.js 26 supports `node --build-sea` but `postject` is the standard injection tool
- Prisma query engine can be included as resource and `PRISMA_QUERY_ENGINE_LIBRARY` set
- Produces single `.exe` sidecar as architected
- Smaller than bundled-runtime layout
- Aligns with STARTUP-AND-DEPLOYMENT-ARCHITECTURE.md decision

## Files to Modify

### Core Implementation
1. `scripts/build-sea.mjs` - True SEA injection with postject
2. `src-tauri/tauri.conf.json` - CSP, externalBin, shell scope
3. `src-tauri/src/sidecar.rs` - Migration runner, initdb idempotency, port allocation
4. `src-tauri/src/config.rs` - Default ports (0), sidecars_dir naming
5. `src-tauri/src/lifecycle.rs` - get_backend_config secret stripping
6. `src-tauri/src/lib.rs` - get_backend_config command return type

### New Files
7. `scripts/build-migrate-sidecar.mjs` - Migration runner sidecar (if separate)
8. Test files for regression verification

### Documentation Updates
9. `docs/INSTALL-OPEN-USE-IMPLEMENTATION-REPORT.md`
10. `docs/INSTALLER-ARTIFACT-VERIFICATION.md`
11. `docs/INSTALL-OPEN-USE-REMEDIATION-REGISTER.md`
12. `INNOWIT_ONE_MASTER_PROJECT_STATUS.md`