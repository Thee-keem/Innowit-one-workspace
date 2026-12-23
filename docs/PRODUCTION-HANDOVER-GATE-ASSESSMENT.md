# PRODUCTION HANDOVER GATE ASSESSMENT

**Project:** Innowit One  
**Date:** 2026-12-03  
**Workstream:** Workstream B (Production Handover Assessment)  
**Authoritative Status Register:** `INNOWIT_ONE_MASTER_PROJECT_STATUS.md`  
**Phase 8.1 Status:** **CLOSED** (`docs/PHASE-8.1-PRODUCTION-HANDOVER-CLOSURE.md`)  
**Current Release Verdict:** **CONDITIONAL GO**

---

## 1. Executive Summary & Preserved Phase 8.1 Baseline

This assessment evaluates only the three remaining production release gates required to move from **CONDITIONAL GO** to unconditional **GO**. Phase 8.1 remains closed; no completed remediation was reopened, no application code or production infrastructure was modified, and `innowit_one` remained strictly untouched.

Preserved Phase 8.1 baseline evidence:
- **B-01 (Build & CJS/ESM Startup):** `npm run build` -> `npm run server:build` (emitting `dist/server/package.json` `{"type": "commonjs"}`) -> `npm run server:start` (`node dist/server/index.js`) verified locally against `innowit_one_phase5_test` (`GET /health` and `GET /ready` HTTP `200`; `server-build-module.test.ts` `2/2`).
- **B-02 (Backup/Restore Drill):** `docs/operations/PRODUCTION-BACKUP-RESTORE-RUNBOOK.md` (`OPS-B02-RUNBOOK`) and isolated `pg_restore` drill on `innowit_one_phase8_restore_drill` verified (`6,858 ms`, `0` errors, 1:1 parity across `123` tables).
- **Application CSP & Local Proxy Simulation:** `server/config/security.ts` + `server/index.ts` (`4/4` tests in `csp-security.test.ts`, `0` Chrome violations on `dist/`), plus isolated local reverse-proxy simulation (`http://localhost:4174`, single non-duplicated `Content-Security-Policy` header).
- **Regression Suite:** `32/32` Vitest files, `437/437` tests (`0` skipped, `0` failed, `RUN_PG_CONCURRENCY=1`), `npm test` `5/5` (`19/19`), `vitest.erp.config.ts` `1/1` (`7/7`), `npm run lint` exit `0`.

### Gate Summary Matrix

| Gate | Description | Current Status | Blocking Reason |
|---|---|---|---|
| **Gate 1** | Actual production hosting & CSP verification | **BLOCKED — AUTHORIZATION/ACCESS REQUIRED** | No production host/proxy access or authorization; no proxy config in repo |
| **Gate 2** | Production PostgreSQL WAL archiving, retention, monitoring, & PITR | **BLOCKED — AUTHORIZATION/ACCESS REQUIRED** | Production DB `innowit_one` protected/unauthorized; local PG 17 `archive_mode = off` |
| **Gate 3** | Approved production release procedure (env, backup, migration, startup, sign-off) | **BLOCKED — AUTHORIZATION/ACCESS REQUIRED** | Production secrets, `pg_dump -Fc`, `prisma migrate deploy`, and live startup require explicit authorization |

---

## 2. Gate 1 — Actual Production Hosting and CSP Verification

- **Current Status:** **BLOCKED — AUTHORIZATION/ACCESS REQUIRED**

### Evidence Distinction (Do Not Conflate)
1. **Application-level CSP (Already Verified):** `buildCspDirectives` / `buildHelmetOptions` in `server/config/security.ts` and `server/index.ts` verified via `4/4` unit tests (`server/tests/csp-security.test.ts`) and headless Chrome on `dist/` (`0` CSP violations, `0` console errors).
2. **Isolated Local Reverse-Proxy Simulation (Already Verified):** Local HTTP proxy (`http://localhost:4174`) serving `dist/` and proxying `/api/*`, `/health`, `/ready`, `/socket.io/*` to `node dist/server/index.js` on `127.0.0.1:3101` returned HTTP `200` with a single, non-duplicated `Content-Security-Policy` header.
3. **Actual Production Reverse-Proxy / Static Host (NOT VERIFIED):** No Nginx, Caddy, Apache, Docker, PM2, or CDN configuration files exist in `Innowit-one-workspace`, and no production host URL or SSH/control-plane access is authorized.

### Evidence Still Missing
- Actual production reverse-proxy and static-hosting architecture definition (e.g., Nginx/Caddy/CDN config serving `dist/` and proxying `/api/*`, `/health`, `/ready`, `/socket.io/*`).
- Live HTTP response header capture on `/`, `/health`, `/ready`, and `/api/*` confirming a single, non-duplicated, non-overwritten `Content-Security-Policy` header matching `buildHelmetOptions('production', ...)`.
- Live browser verification confirming API calls and Socket.IO (`wss://` / `https://`) connectivity under the production CSP with `0` console errors and `0` CSP violations.

### Access, Approval, and Ownership
- **Required Access:** Production reverse-proxy/CDN host read access (or configuration export) and live production HTTPS endpoint access.
- **Required Explicit User Approval:** Explicit authorization to inspect production proxy configuration and run read-only header/browser checks against the production origin.
- **Responsible Operational Role:** Platform / Security Engineer (proxy config) and Release Verifier (live header/browser check).

### Verification Procedure (When Authorized)
1. Inspect live Nginx/Caddy/CDN configuration to confirm static `dist/` delivery, `/api/*` and `/socket.io/*` WebSocket upgrade proxying, and single-source CSP header emission.
2. Run `curl -sI https://<prod-domain>/` and `curl -sI https://<prod-domain>/health` to verify exactly one `Content-Security-Policy` header with no `unsafe-eval`, no `unsafe-inline` in `script-src`, and no `*` wildcards.
3. Open the production URL in a real/headless browser, exercise login, API requests, and Socket.IO connection, and confirm `0` CSP violations and `0` console errors.

### Risks and Release Impact
- **Risk:** If a production proxy or CDN injects a conflicting/missing CSP header or strips WebSocket `Upgrade` headers, the frontend SPA may fail to load assets, call APIs, or establish Socket.IO connections.
- **Release Impact:** Blocks unconditional **GO** until live production headers and browser behavior are verified.

---

## 3. Gate 2 — Production PostgreSQL WAL Archiving, Retention, Monitoring, and PITR

- **Current Status:** **BLOCKED — AUTHORIZATION/ACCESS REQUIRED**

### Evidence Already Available
- `docs/operations/PRODUCTION-BACKUP-RESTORE-RUNBOOK.md` (`OPS-B02-RUNBOOK`) defines RPO (`<= 1 hour` with WAL archiving), RTO (`<= 2 hours`), retention (`30` daily, `12` weekly, `12` monthly), `pg_dump -Fc` + SHA-256 procedures, and isolated restore steps.
- `docs/PHASE-8.1-PRODUCTION-HANDOVER-CLOSURE.md` Section 10 documents the 10-point WAL/PITR provisioning checklist.
- Isolated `pg_restore` drill on `innowit_one_phase8_restore_drill` passed (`6,858 ms`, `0` errors, 1:1 parity across `123` tables). **This does not prove production WAL archiving or PITR readiness.**
- Local PostgreSQL 17 inspection (`innowit_one_phase5_test`) confirmed `wal_level = replica`, `archive_mode = off`, `archive_command = (disabled)`.

### Evidence Still Missing
- Production `SHOW wal_level;` (`replica` or `logical`), `SHOW archive_mode;` (`on`), and effective `archive_command` / WAL shipping integration.
- `SELECT * FROM pg_stat_archiver;` showing `archived_count > 0` and `failed_count = 0`.
- Encrypted, immutable off-host archive destination listing (base backups + continuous WAL segments).
- Configured retention and lifecycle policy (`30` daily / `12` weekly / `12` monthly) and archive integrity SHA-256 verification.
- Active monitoring and alerting for `pg_stat_archiver.failed_count > 0`, `last_archived_time` staleness (`> 15 min`), and storage thresholds.
- Business-approved RPO/RTO sign-off (`OPS-B02-RUNBOOK`).
- Isolated PITR replay drill log (base backup + `recovery_target_time` WAL replay on a staging host) with `_prisma_migrations` parity and row-count consistency evidence.

### Access, Approval, and Ownership
- **Required Access:** Production PostgreSQL host/DBA access, off-host object storage/backup vault access, monitoring/alerting console, and an isolated staging restore host.
- **Required Explicit User Approval:** Explicit authorization to configure `archive_mode = on` / `archive_command` on production PostgreSQL (including any required PostgreSQL restart window) and to run an isolated PITR drill.
- **Responsible Operational Role:** DevOps / DBA (infrastructure, WAL/PITR configuration, alerting) and Release Manager (RPO/RTO sign-off).

### Verification Procedure (When Authorized)
1. Query production PostgreSQL (`SHOW wal_level;`, `SHOW archive_mode;`, `SHOW archive_command;`, `SELECT * FROM pg_stat_archiver;`).
2. Verify off-host encrypted bucket/vault contains recent base backup + WAL segments with matching SHA-256 manifests and lifecycle rules.
3. Trigger/verify archive failure alerting in staging/monitoring.
4. Execute an isolated PITR restore to a staging instance at a chosen `recovery_target_time`, run `npx prisma migrate status`, verify critical table row counts, and record duration against `RTO <= 2 hours`.

### Risks and Release Impact
- **Risk:** Without `archive_mode = on` and verified PITR, any post-cutover corruption or accidental data loss can only recover to the last daily `pg_dump` (up to 24h data loss) rather than `RPO <= 1 hour`.
- **Release Impact:** Blocks unconditional **GO** for production cutover.

---

## 4. Gate 3 — Approved Production Release Procedure

- **Current Status:** **BLOCKED — AUTHORIZATION/ACCESS REQUIRED**

### 10-Step Release Readiness Breakdown

| # | Release Step | Documented? | Non-Prod Verified? | Prod Authorized / Executed? | Notes & Evidence |
|---|---|---|---|---|---|
| 1 | Production environment & secrets configuration | Yes (`PHASE-8.1` §6, `.env.example`) | Yes (`.env.test` local prod-mode run) | **No** | Required vars: `NODE_ENV=production`, `PORT`, `HOST`, `DATABASE_URL`, `FRONTEND_URL`, `PUBLIC_API_URL`, `JWT_SECRET`, `ENCRYPTION_KEY`, etc. |
| 2 | Connectivity & dependency verification | Yes (`PHASE-8.1` §6) | Yes (`innowit_one_phase5_test` PG 17 + Node `v26.13.0`) | **No** | Requires verifying production PostgreSQL reachability and external eTIMS endpoints |
| 3 | Approved pre-migration `pg_dump -Fc` backup | Yes (`OPS-B02-RUNBOOK` §2.1) | Yes (`test_backup_drill.dump` on test DB) | **No** | Must run against `innowit_one` before any migration |
| 4 | Backup integrity verification (`SHA-256` + `pg_restore --list`) | Yes (`OPS-B02-RUNBOOK` §2.1, §3.1) | Yes (`565,578` bytes, `1,144` TOC entries) | **No** | Must verify production dump before `migrate deploy` |
| 5 | Confirmation of viable recovery procedure | Yes (`OPS-B02-RUNBOOK` §3-4) | Yes (isolated restore drill `6,858 ms`) | **No** | Note: `20261128_phase5_idempotency` backfill cannot be reversed by SQL alone; rollback requires pre-migration `pg_dump` restore |
| 6 | Prisma migration inventory & deployment plan | Yes (`prisma/migrations/`, `MASTER_STATUS`) | Yes (`15/15` migrations on test DB) | **No** | `15` migrations in repo; `8` pending on `innowit_one` per Phase 8 readiness report |
| 7 | Approved `npx prisma migrate deploy` execution | Yes (`OPS-B02-RUNBOOK` §4) | Yes (applied to `innowit_one_phase5_test`) | **No** | Requires explicit maintenance window and user authorization |
| 8 | Post-migration verification (`prisma migrate status`) | Yes (`OPS-B02-RUNBOOK` §3.2) | Yes (`Database schema is up to date!`) | **No** | Must confirm `15/15` applied with `0` failed migrations on `innowit_one` |
| 9 | Application startup, readiness, & health checks | Yes (`PHASE-8.1` §6) | Yes (`GET /health` & `GET /ready` HTTP `200`) | **No** | Build order mandatory: `npm run build` THEN `npm run server:build` THEN `npm run server:start` |
| 10 | Release sign-off & rollback ownership | Yes (`PHASE-8.1` §16, `OPS-B02-RUNBOOK`) | N/A | **No** | Requires named Release Manager, DBA, and Platform Engineer sign-off |

### Access, Approval, and Ownership
- **Required Access:** Production server/container environment, production secret store, and production PostgreSQL (`innowit_one`) credentials.
- **Required Explicit User Approval:** Explicit maintenance-window authorization for pre-migration `pg_dump`, `npx prisma migrate deploy`, production build/startup, and live smoke verification.
- **Responsible Operational Role:** Release Manager (go/no-go & rollback authority), DBA (backup & `migrate deploy`), DevOps / Platform Engineer (build, env injection, `server:start`).

### Risks and Release Impact
- **Risk:** Executing `npm run server:build` before `npm run build` (`vite build` sets `emptyOutDir: true`) deletes `dist/server/`. Running `migrate deploy` without a verified `pg_dump -Fc` snapshot leaves no lossless rollback for backfill migrations.
- **Release Impact:** Blocks production deployment until all 10 steps are authorized and executed in sequence.

---

## 5. Practical Execution Sequence for Eventual Authorized Handover

*(For planning only — do NOT execute without explicit user authorization.)*

1. **Governance & Freeze Confirmation:** Confirm `HEAD` (`4039982` or approved release tag), `baseline-diffs.patch` disposition (archive/discard), and maintenance window approval.
2. **Gate 2 Pre-Cutover (DBA):** Enable/verify PostgreSQL `archive_mode = on` and off-host `archive_command` on production, confirm `pg_stat_archiver` health, and complete an isolated PITR replay drill.
3. **Gate 3 Backup & Migration (DBA):** Capture pre-migration `pg_dump -Fc` of `innowit_one`, record SHA-256 and `pg_restore --list`, run `npx prisma migrate deploy` (`8` pending migrations), and confirm `npx prisma migrate status` exits `0`.
4. **Gate 3 Build & Startup (DevOps):** Inject production environment variables, run `npm run build` followed by `npm run server:build`, start `NODE_ENV=production npm run server:start`, and verify local `GET /health` and `GET /ready` return HTTP `200`.
5. **Gate 1 Proxy & CSP Verification (Platform/Security):** Configure production reverse proxy/CDN serving `dist/` and proxying `/api/*`, `/health`, `/ready`, `/socket.io/*`; verify single non-duplicated `Content-Security-Policy` header and `0` browser console/CSP errors.
6. **Final Release Sign-Off:** Record all Gate 1, Gate 2, and Gate 3 evidence in `INNOWIT_ONE_MASTER_PROJECT_STATUS.md` and transition verdict from **CONDITIONAL GO** to **GO**.
