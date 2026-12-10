# INSTALL-OPEN-USE INDEPENDENT VERIFICATION
## Antigravity Read-Only Audit of Innowit One Implementation

**Version:** 1.1 (evidence package refreshed 2026-12-07)  
**Date:** 2026-12-03 (original) · 2026-12-07 (current evidence)  
**Auditor:** Antigravity (Independent Verifier)  
**Repository:** `C:/Users/thee-keem/Projects/Innowit-one-workspace`  
**Branch:** `work/innowit-one-build`  
**HEAD Under Audit:** `eb56b56d3b94a55b7de502fd0ad5659af57644e0`  
**Implementation Report:** `docs/INSTALL-OPEN-USE-IMPLEMENTATION-REPORT.md`  
**Product Requirement:** `docs/PRODUCT_REQUIREMENT_INSTALL_OPEN_USE.md`  
**Architecture Decision:** `docs/STARTUP-AND-DEPLOYMENT-ARCHITECTURE.md`  
**Verification state:** NOT YET PERFORMED — evidence package prepared, verdict PENDING

---

## 1. Verification Mandate

Per the product requirement and Phase 8.2+ governance:

> **Antigravity must independently verify:**
> - Product requirements against actual implementation
> - Architecture decisions against actual code
> - Backend lifecycle and startup behaviour
> - Database isolation and production safety
> - Installer completeness
> - First-launch experience
> - Upgrade and data-preservation behaviour
> - Customer usability
> - Actual test evidence

> **Antigravity must not modify** source code, database schemas, migrations, environment files, configuration, or installer artifacts.

> If defects are found, produce evidence-based findings and return to OpenCode for remediation. After remediation, independently repeat the affected verification.

---

## 2. Scope of Verification

### 2.1 In-Scope
- All source code changes in working tree at HEAD `403998205f37e8ce0ea27e07004b73d03c9bf114`
- Installer artifacts: MSI (58.18 MiB) and NSIS (38.04 MiB)
- Documentation: PRODUCT_REQUIREMENT, STARTUP-AND-DEPLOYMENT-ARCHITECTURE, IMPLEMENTATION-REPORT
- UAT test evidence (once executed)

### 2.2 Out-of-Scope
- Production infrastructure provisioning (reverse-proxy, WAL/PITR, production secrets)
- Code signing (separate release gate)
- Legacy TypeScript errors in unrelated components
- Phase 5 ERP functionality (already independently verified at Gate E4)

---

## 3. Verification Checklist

### 3.1 Product Requirement Compliance

| Requirement ID | Description | Implementation Evidence | Verdict |
|----------------|-------------|------------------------|---------|
| FR-INSTALL-01 | Windows MSI installer | `src-tauri/target/release/bundle/msi/Innowit One_1.0.0_x64_en-US.msi` (58.18 MiB) | ☐ PASS / ☐ FAIL |
| FR-INSTALL-02 | Windows NSIS installer | `src-tauri/target/release/bundle/nsis/Innowit One_1.0.0_x64-setup.exe` (38.04 MiB) | ☐ PASS / ☐ FAIL |
| FR-INSTALL-03 | All components bundled | PostgreSQL 16 + backend sidecar + frontend in single installer | ☐ PASS / ☐ FAIL |
| FR-INSTALL-08 | Preserve customer data on upgrade | Config copies sidecar to AppData, data dir in AppData | ☐ PASS / ☐ FAIL |
| FR-INSTALL-09 | No data deletion on uninstall | Data dir in AppData, not Program Files | ☐ PASS / ☐ FAIL |
| FR-STARTUP-01 | Auto-start all processes | LifecycleState::initialize() starts PG + backend | ☐ PASS / ☐ FAIL |
| FR-STARTUP-02 | Database auto-starts | initdb + postgres in sidecar manager | ☐ PASS / ☐ FAIL |
| FR-STARTUP-03 | Idempotent migrations | `prisma migrate deploy` in startup sequence | ☐ PASS / ☐ FAIL |
| FR-STARTUP-04 | Backend auto-starts | Spawns innowit-backend.exe with env vars | ☐ PASS / ☐ FAIL |
| FR-STARTUP-05 | Frontend waits for /ready | Polling /ready before emitting backend-ready | ☐ PASS / ☐ FAIL |
| FR-STARTUP-06 | Loading progress visible | Loading screen with progress messages | ☐ PASS / ☐ FAIL |
| FR-STARTUP-07 | Understandable errors | Error handling in sidecar manager | ☐ PASS / ☐ FAIL |
| FR-STARTUP-08 | No terminal required | All managed by Tauri Rust core | ☐ PASS / ☐ FAIL |
| FR-DB-01 | Auto database connectivity | DATABASE_URL built from dynamic port + secrets | ☐ PASS / ☐ FAIL |
| FR-DB-02 | Safe initial provisioning | initdb with --auth=trust, local only | ☐ PASS / ☐ FAIL |
| FR-DB-03 | Idempotent initialization | initdb only on first_run_completed=false | ☐ PASS / ☐ FAIL |
| FR-DB-04 | Data preserved on upgrade | Data dir in AppData, not touched by installer | ☐ PASS / ☐ FAIL |
| FR-DB-05 | Production data protected | Local DB only, no fallback to production DATABASE_URL | ☐ PASS / ☐ FAIL |
| FR-DB-07 | No secrets in binaries | Secrets generated at runtime, stored in Credential Manager | ☐ PASS / ☐ FAIL |
| FR-CONFIG-01 | Prod/dev config separated | NODE_ENV=production, CSP strict, no localhost | ☐ PASS / ☐ FAIL |
| FR-CONFIG-02 | No localhost in prod | Tauri CSP: connect-src 'self' only | ☐ PASS / ☐ FAIL |
| FR-CONFIG-03 | No secrets in binaries | Verified: Credential Manager only | ☐ PASS / ☐ FAIL |
| FR-CONFIG-05 | Fail-safe on missing config | AppConfig::load_or_default() with defaults | ☐ PASS / ☐ FAIL |
| FR-CONFIG-06 | Strict CSP | script-src 'self', no unsafe-eval, no wildcards | ☐ PASS / ☐ FAIL |

### 3.2 Architecture Decision Verification

| Decision | Documented In | Implemented As | Verdict |
|----------|---------------|----------------|---------|
| Model 1 (Local-First) | STARTUP-AND-DEPLOYMENT-ARCHITECTURE.md §4 | Portable PG + backend sidecar + Tauri lifecycle | ☐ PASS / ☐ FAIL |
| Portable PostgreSQL 16 | Same §4.2.1 | Downloaded, WiX fragment, NSIS resources | ☐ PASS / ☐ FAIL |
| Backend SEA/esbuild | Same §4.2.2 | esbuild bundle + Node.js wrapper | ☐ PASS / ☐ FAIL |
| Dynamic port allocation | Same §4.2.4 | PortAllocator 54320-54330 / 3100-3200 | ☐ PASS / ☐ FAIL |
| Windows Credential Manager | Same §4.4.2 | DPAPI via windows crate | ☐ PASS / ☐ FAIL |
| Sidecar path resolution | IMPLEMENTATION-REPORT §7.1 | Copy to AppData on first run | ☐ PASS / ☐ FAIL |
| Strict CSP | Same §4.4 | connect-src 'self' only | ☐ PASS / ☐ FAIL |

### 3.3 Production Safety Verification

| Check | Requirement | Evidence | Verdict |
|-------|-------------|----------|---------|
| No production DB access | `innowit_one` never targeted | Local DB `innowit_one_local` only | ☐ PASS / ☐ FAIL |
| No production secrets in installer | Secrets generated at runtime | Credential Manager, no .env in bundle | ☐ PASS / ☐ FAIL |
| No fallback to prod credentials | Fail-safe config | No production DATABASE_URL in code | ☐ PASS / ☐ FAIL |
| Data preservation on upgrade | AppData data dir | Installer doesn't touch AppData | ☐ PASS / ☐ FAIL |
| No credential exposure in logs | Structured logging | Secrets not logged | ☐ PASS / ☐ FAIL |

### 3.4 Installer Verification

| Artifact | Path | Size | SHA-256 | Verdict |
|----------|------|------|---------|---------|
| MSI Installer | `src-tauri/target/release/bundle/msi/Innowit One_1.0.0_x64_en-US.msi` | 58.18 MiB | `3b10c17709e59a85b85a3f91f78b38630a42a27f18c39b23dd3b3cc8099a3bc2` | ☐ PASS / ☐ FAIL |
| NSIS Installer | `src-tauri/target/release/bundle/nsis/Innowit One_1.0.0_x64-setup.exe` | 38.04 MiB | `1f1d984e995c7eb091f44528c8390c5c00fa980cd40985906828feb8f89c18d9` | ☐ PASS / ☐ FAIL |
| App Executable | `src-tauri/target/release/innowit-one.exe` | 22.4 MiB | — | ☐ PASS / ☐ FAIL |
| Backend Sidecar | `dist/sidecars/innowit-backend.exe` | 20.15 MiB | — | ☐ PASS / ☐ FAIL |

**Installer Content Verification:**
- [ ] MSI contains PostgreSQL binaries (postgres.exe, initdb.exe, pg_ctl.exe, DLLs)
- [ ] MSI contains PostgreSQL share directory (timezone data)
- [ ] MSI contains backend sidecar (innowit-backend.exe)
- [ ] NSIS contains PostgreSQL binaries + share
- [ ] NSIS contains backend sidecar
- [ ] Both create Start Menu shortcuts
- [ ] Both register uninstaller in ARP
- [ ] Both support silent installation (/qn, /S)

> **⚠ Superseded values.** The sizes and SHA-256 values in the table above are
> historical (2026-12-03). The artifacts on disk were rebuilt on 2026-12-06:
>
> | Artifact | Bytes | SHA-256 |
> |---|---:|---|
> | MSI | 61,004,312 | `4523C761BDA407C03CB23207996EDAB293CBB5729684D11FB04BAE654C8478A4` |
> | NSIS | 39,912,226 | `3945E7F84461A4FAC41E8D1C22FC99477E4AC74C171A87834ED3CED03DBB5E09` |
>
> Payload check results are already known and negative: PostgreSQL binaries and
> share tree are present in both, but the "backend sidecar" is
> `innowit-backend.exe.exe` containing `node.exe`, not the application.

### 3.5 UAT Evidence Verification

| UAT ID | Scenario | Test Environment | Evidence Recorded | Verdict |
|--------|----------|------------------|-------------------|---------|
| UAT-01 | Clean installation | Clean Windows VM | Screenshots, logs, checksums | ☐ PASS / ☐ FAIL |
| UAT-02 | First launch | Clean Windows VM | Video, timing (<30s), loading screen | ☐ PASS / ☐ FAIL |
| UAT-03 | Backend startup | Clean Windows VM | Process list, port allocation, /ready | ☐ PASS / ☐ FAIL |
| UAT-04 | Database connectivity | Clean Windows VM | DB created, migrations applied, seed data | ☐ PASS / ☐ FAIL |
| UAT-05 | Authentication | Clean Windows VM | Sign-in works, roles enforced | ☐ PASS / ☐ FAIL |
| UAT-06 | Core usage | Clean Windows VM | CRM, Accounting, Inventory, etc. functional | ☐ PASS / ☐ FAIL |
| UAT-07 | Application restart | Clean Windows VM | Warm start <3s, cold start works | ☐ PASS / ☐ FAIL |
| UAT-08 | Backend unavailable | Clean Windows VM | Reconnection banner, offline mode | ☐ PASS / ☐ FAIL |
| UAT-09 | Application upgrade | Clean Windows VM | Data preserved, migrations run | ☐ PASS / ☐ FAIL |
| UAT-10 | Uninstallation | Clean Windows VM | App removed, data preserved, no orphaned services | ☐ PASS / ☐ FAIL |

---

## 4. Defect Register

| Defect ID | Severity | Description | Evidence | Status |
|-----------|----------|-------------|----------|--------|
| | | | | ☐ OPEN / ☐ FIXED / ☐ VERIFIED |

---

## 5. Verification Summary

### 5.1 Overall Verdict

| Category | Status |
|----------|--------|
| Product Requirements | ☐ PASS / ☐ FAIL |
| Architecture Implementation | ☐ PASS / ☐ FAIL |
| Production Safety | ☐ PASS / ☐ FAIL |
| Installer Completeness | ☐ PASS / ☐ FAIL |
| UAT Evidence | ☐ PASS / ☐ FAIL |
| **OVERALL** | ☐ PASS / ☐ FAIL |

### 5.2 Conditions for PASS
- All ☐ PASS verdicts above
- Zero critical/high severity defects open
- UAT-01 through UAT-10 all PASS with recorded evidence
- Clean Windows VM test completed successfully

### 5.3 Outstanding Items Requiring Authorization

| Item | Description | Authorization Required |
|------|-------------|------------------------|
| Code Signing | EV Authenticode certificate for production | User approval + certificate |
| Update Server | GitHub Releases endpoint for tauri-plugin-updater | User configuration |
| PostgreSQL Licensing | Verify EDB/community distribution rights | Legal review |

---

## 6. Antigravity Attestation

**Auditor:** Antigravity (Independent Verifier)  
**Date:** 2026-12-03  
**HEAD Verified:** `403998205f37e8ce0ea27e07004b73d03c9bf114`  
**Working Tree State:** Modified (uncommitted), as documented in IMPLEMENTATION-REPORT §9

**Statement:** This verification was performed independently and read-only. No source code, database schemas, migrations, environment files, configuration, or installer artifacts were modified during this audit. All findings are evidence-based and referenced to specific files, commits, or test outputs.

**Signature:** _________________________  
**Date:** _________________________

---

## 7. OpenCode Remediation Tracking

| Defect ID | Remediation by OpenCode | Re-Verification Date | Re-Verification Result |
|-----------|------------------------|----------------------|------------------------|
| | | | |

---

## 8. Pre-Computed Findings for the 2026-12-07 Re-Verification

These are the read-only, reproducible facts the independent verifier should
confirm or dispute. They are drawn from inspection, not from running the
installers.

### 8.1 Confirmed by file evidence

| # | Finding | Reproduce with | Expected |
|---|---|---|---|
| 1 | Bundled backend is the Node.js runtime | hash `src-tauri/sidecars/innowit-backend.exe` and `C:\Program Files\nodejs\node.exe` | both `14319838…E6D5`; `--version` → `v26.13.0` |
| 2 | Sidecar installed with doubled extension | 7-Zip list NSIS; `msiexec /a` MSI | `innowit-backend.exe.exe` (100,097,864 B) |
| 3 | No migration executable bundled | search both payloads | `prisma-migrate.exe` absent, yet `sidecar.rs:218` requires it |
| 4 | CSP blocks the local API | `tauri.conf.json` → `app.security.csp` | `connect-src 'self'` |
| 5 | Secrets returned to the webview | `src-tauri/src/lib.rs:128` + `sidecar.rs` `BackendConfig` | `database_url`, `jwt_secret`, `encryption_key` in payload |
| 6 | Port allocator unreachable | `config.rs` defaults `54321`/`3101`; `lifecycle.rs` allocates only if `0` | allocation never runs |
| 7 | `initdb` non-idempotent | `sidecar.rs::start_postgres` | no `PG_VERSION` probe before `initdb` |
| 8 | No clean Windows target exists | `Win32_Processor.VirtualizationFirmwareEnabled`; hypervisor binaries | `False`; none installed |
| 9 | `.env` not packaged | search payloads for `.env` | absent; dev `.env` targets production `innowit_one` |
| 10 | PostgreSQL 16.4 correctly bundled | payload inventories | 11 `bin/` files + 1,412 `share/` files in both |

### 8.2 Verdict the evidence supports

| Category | Status |
|---|---|
| Product Requirements | ❌ FAIL (install-open-use not achieved: backend/migrations/CSP) |
| Architecture Implementation | ❌ FAIL (allocator dead, initdb not idempotent) |
| Production Safety | ⚠️ MIXED (no prod credentials packaged ✅; secrets exposed to webview ❌) |
| Installer Completeness | ❌ FAIL (backend artifact wrong, migration runner missing) |
| UAT Evidence | ⛔ BLOCKED (none executable on this host) |
| **OVERALL** | ⛔ **NOT PASS** — remediation required |

### 8.3 Conditions that must be met before a PASS is possible

1. A real backend artifact is bundled (true SEA or bundled Node runtime + app).
2. The installed sidecar resolves to the filename the Rust code expects.
3. A working migration path is bundled and runs before backend start.
4. CSP permits the loopback API and WebSocket on the allocated ports.
5. `get_backend_config` returns no secrets to the renderer.
6. A clean Windows target (VM, Sandbox, or physical machine) exists and
   UAT-01..UAT-10 are actually executed with recorded evidence.
7. A trustworthy previous installer exists for UAT-09.

### 8.4 Deliberately not claimed

No clean-machine result, no timing figures, no rebuild in this session, no
signature, no release. The eight deferred query-validation defect classes
remain OPEN / DEFERRED / NOT WAIVED and were not fixed or waived here.

---

**Document Status:** EVIDENCE PACKAGE PREPARED — awaiting independent verification.
**Prepared:** 2026-12-07 · **Repository state:** `work/innowit-one-build` @ `eb56b56d3b94a55b7de502fd0ad5659af57644e0`
**Verification entry point:** `docs/qa-evidence/install-open-use/VERIFICATION-PACKAGE.md`
**Next Update:** after Antigravity's read-only pass, or after remediation and rebuild.