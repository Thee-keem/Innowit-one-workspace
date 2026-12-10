# STARTUP AND DEPLOYMENT ARCHITECTURE
## Innowit One — Architecture Assessment and Decision

**Version:** 1.0  
**Date:** 2026-12-03  
**Repository:** `C:/Users/thee-keem/Projects/Innowit-one-workspace`  
**Branch:** `work/innowit-one-build`  
**HEAD:** `403998205f37e8ce0ea27e07004b73d03c9bf114`

> **Status note added 2026-12-07.** This document remains the *design*
> decision. It is not a statement of implementation status. A byte-level audit
> of the current installers (`docs/INSTALLER-ARTIFACT-VERIFICATION.md`) shows
> the following §9 items are **not** complete despite appearing implemented:
> Backend SEA compilation (the bundled "backend" is `node.exe`), migration
> runner integration (no `prisma-migrate.exe`), CSP hardening (`connect-src
> 'self'` blocks the required loopback API), and clean-VM testing (no clean
> Windows target exists on this host). Full register:
> `docs/INSTALL-OPEN-USE-REMEDIATION-REGISTER.md`.

---

## 1. Executive Summary

This document assesses the existing Innowit One architecture against the **Install, Open, Use** product requirement and recommends a deployment architecture that enables a non-technical customer to use the application immediately after installation.

**Recommendation: Model 1 — Locally Managed Backend and Database (with Portable PostgreSQL and Compiled Backend Sidecar)**

This model provides the only true zero-configuration experience for non-technical Windows users, aligns with the existing Tauri 2 + Express + PostgreSQL stack, and maintains full data sovereignty for the customer.

---

## 2. Current Architecture Assessment

### 2.1 Existing Components

| Component | Technology | Current State | Production Gaps |
|-----------|------------|---------------|-----------------|
| **Frontend** | React 19 + TypeScript + Vite | Builds to `dist/`, served by Vite dev server (port 3002) | Embedded in Tauri binary ✅ |
| **Backend** | Express + TypeScript + Socket.IO | Runs on `localhost:3001`, manual `npm run server:start` | Not auto-started, not bundled ❌ |
| **Database** | PostgreSQL 16+ via Prisma ORM | External managed instance (`innowit_one_phase5_test`) | Not bundled, not auto-provisioned ❌ |
| **Desktop** | Tauri 2 (Rust) | MSI + NSIS installers built, WebView2 bundled | Only loads frontend, expects running backend ❌ |
| **Installer** | WiX (MSI) + NSIS | Working, unsigned, 7.19 MiB / 4.85 MiB | No backend/database included ❌ |
| **Configuration** | `.env` files, `VITE_API_URL` | Development assumes `localhost:3001` | No production config separation ❌ |
| **CSP** | Helmet + Tauri CSP | Dev allows `localhost:3001`, production dynamic | Tauri CSP still allows localhost ❌ |
| **Updates** | None configured | Manual reinstall required | `tauri-plugin-updater` not integrated ❌ |

### 2.2 Critical Path Analysis

**Current Launch Flow (Broken for Customers):**
```
User clicks "Innowit One" shortcut
       ↓
Tauri app launches → loads frontend from embedded `dist/`
       ↓
Frontend tries to connect to `http://localhost:3001/api` (hardcoded fallback in CSP)
       ↓
❌ Connection refused — backend not running
       ↓
User sees blank screen or "Failed to connect" error
```

**Required Launch Flow:**
```
User clicks "Innowit One" shortcut
       ↓
Tauri app launches
       ↓
Rust sidecar manager starts PostgreSQL (portable) → runs migrations → starts Express backend (compiled)
       ↓
Frontend loads → Tauri emits `backend-ready` with dynamic API URL
       ↓
Frontend connects to `http://127.0.0.1:<dynamic_port>/api`
       ↓
✅ Sign-in screen → workspace functional
```

---

## 3. Deployment Model Evaluation

### 3.1 Model 1: Locally Managed Backend and Database

**Description:** All components (PostgreSQL, Express backend, React frontend) run locally on the customer's machine, managed by the Tauri application.

| Aspect | Assessment |
|--------|------------|
| **Customer Experience** | ✅ True zero-config: install → open → use |
| **Data Sovereignty** | ✅ Full local control, no cloud dependency |
| **Offline Capability** | ✅ 100% functional offline |
| **Existing Stack Compatibility** | ✅ Uses existing PostgreSQL + Prisma + Express |
| **Implementation Effort** | ⚠️ High: portable PostgreSQL, backend compilation, lifecycle management |
| **Installer Size** | ⚠️ ~150-200 MB (PostgreSQL ~80 MB + backend ~20 MB + frontend ~10 MB) |
| **Memory Usage** | ⚠️ ~300-500 MB idle (PostgreSQL + Node.js + WebView2) |
| **Port Conflicts** | ⚠️ Mitigated by dynamic port allocation |
| **Upgrades** | ⚠️ Complex: must preserve data directory, run migrations |
| **Security** | ✅ Loopback only, OS credential store for secrets |
| **Code Signing** | ✅ Standard Authenticode for all binaries |

**Technical Approach:**
- **Portable PostgreSQL:** EDB PostgreSQL or custom portable build (~80 MB), extracted to `Program Files`, data directory in `AppData`
- **Backend Compilation:** `node --experimental-sea-config` or `esbuild` + Single Executable Application (SEA) → single `.exe` sidecar
- **Lifecycle Management:** Rust code in Tauri `setup` hook manages process spawning, health checks, shutdown
- **Port Allocation:** Dynamic ports (PostgreSQL: 54320-54330, Backend: 3100-3200) stored in `%APPDATA%\Innowit One\config.json`
- **Migrations:** `prisma migrate deploy` bundled in backend sidecar or separate migration sidecar

### 3.2 Model 2: Hosted Backend and Centrally Managed Database

**Description:** Desktop app is a thin client connecting to a hosted API (e.g., `api.innowit.com`) and managed PostgreSQL (RDS/Cloud SQL).

| Aspect | Assessment |
|--------|------------|
| **Customer Experience** | ⚠️ Requires internet, account creation, login — not "install, open, use" |
| **Data Sovereignty** | ❌ Customer data on vendor infrastructure |
| **Offline Capability** | ❌ Core features unavailable offline |
| **Existing Stack Compatibility** | ✅ Backend already Express, minimal changes |
| **Implementation Effort** | ✅ Low: Tauri app already expects remote backend |
| **Installer Size** | ✅ Small (~15 MB, frontend only) |
| **Memory Usage** | ✅ Low (~150 MB, WebView2 only) |
| **Infrastructure Cost** | ❌ Ongoing hosting, database, bandwidth, monitoring |
| **Compliance (Kenya)** | ⚠️ Data residency concerns for eTIMS/financial data |
| **Updates** | ✅ Backend updates independent of client |
| **Code Signing** | ✅ Standard |

**Critical Gap:** Violates core requirement — customer must not "configure API endpoints" or "understand frontend/backend architecture." A hosted model requires account provisioning, tenant setup, and network connectivity.

### 3.3 Model 3: Hybrid Architecture

**Description:** Local-first with optional cloud sync. Local PostgreSQL + Express for core operations; background sync to hosted backend when online.

| Aspect | Assessment |
|--------|------------|
| **Customer Experience** | ✅ Works offline, optional cloud features |
| **Data Sovereignty** | ✅ Primary data local, sync opt-in |
| **Offline Capability** | ✅ 100% core functionality |
| **Existing Stack Compatibility** | ⚠️ Requires sync engine, conflict resolution, dual-schema |
| **Implementation Effort** | ❌ Very High: essentially two deployment models |
| **Installer Size** | ⚠️ Same as Model 1 (~150-200 MB) |
| **Complexity** | ❌ Sync conflicts, schema divergence, eventual consistency |
| **Timeline** | ❌ Exceeds current milestone scope |

**Verdict:** Over-engineering for current requirement. Defer to future phase if cloud sync needed.

---

## 4. Recommended Architecture: Model 1 (Local-First)

### 4.1 Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                    INNOWIT ONE (TAURI APP)                      │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │                    RUST CORE (TAURI)                       │  │
│  │  • Sidecar Process Manager                                │  │
│  │  • Port Allocator (dynamic)                               │  │
│  │  • Health Monitor (/ready polling)                        │  │
│  │  • Config Persistence (AppData)                           │  │
│  │  • Lifecycle Hooks (startup/shutdown/crash recovery)      │  │
│  │  • Updater Integration (tauri-plugin-updater)             │  │
│  └───────────────────────────────────────────────────────────┘  │
│                           │                                     │
│         ┌─────────────────┼─────────────────┐                   │
│         ▼                 ▼                 ▼                   │
│  ┌─────────────┐   ┌─────────────┐   ┌─────────────┐           │
│  │ POSTGRESQL  │   │  EXPRESS    │   │   FRONTEND  │           │
│  │  (PORTABLE) │   │  (SIDECAR)  │   │  (EMBEDDED) │           │
│  │             │   │             │   │             │           │
│  │ • initdb    │   │ • SEA binary│   │ • React 19  │           │
│  │ • data dir  │   │ • Prisma    │   │ • Vite build│           │
│  │   in AppData│   │   Client    │   │   in binary │           │
│  │ • dynamic   │   │ • Socket.IO │   │ • API URL   │           │
│  │   port      │   │   from Rust │   │   from Rust │           │
│  └─────────────┘   └─────────────┘   └─────────────┘           │
│         │                 │                 │                   │
│         └─────────────────┴─────────────────┘                   │
│                           │                                     │
│                    127.0.0.1 (loopback only)                    │
└─────────────────────────────────────────────────────────────────┘
```

### 4.2 Component Specifications

#### 4.2.1 Portable PostgreSQL
| Property | Value |
|----------|-------|
| **Version** | PostgreSQL 16.x (same as production) |
| **Distribution** | Custom portable build or EDB portable |
| **Size** | ~80 MB (binaries + libs) |
| **Install Location** | `%PROGRAMFILES%\Innowit One\postgresql\` (read-only) |
| **Data Directory** | `%APPDATA%\Innowit One\database\` (persistent, preserved on upgrade) |
| **Port** | Dynamic (54320-54330), stored in config |
| **Authentication** | Local trust (`host all all 127.0.0.1/32 trust`) + generated password in Windows Credential Manager |
| **Initialization** | `initdb -D %APPDATA%\Innowit One\database --auth=trust` on first run |
| **Startup** | `postgres -D %APPDATA%\Innowit One\database -p <port> -k "" -h 127.0.0.1` |
| **Shutdown** | `pg_ctl -D %APPDATA%\Innowit One\database stop -m fast` |

#### 4.2.2 Express Backend Sidecar
| Property | Value |
|----------|-------|
| **Build Method** | Node.js Single Executable Application (SEA) via `node --experimental-sea-config` |
| **Source** | `dist/server/` (CommonJS output from `npm run server:build`) |
| **Size** | ~20-30 MB (includes Node.js runtime + dependencies) |
| **Install Location** | `%PROGRAMFILES%\Innowit One\sidecars\innowit-backend.exe` |
| **Configuration** | Injected at runtime via environment variables from Rust |
| **Required Env Vars** | `PORT`, `HOST=127.0.0.1`, `DATABASE_URL`, `NODE_ENV=production`, `JWT_SECRET`, `ENCRYPTION_KEY`, `FRONTEND_URL=tauri://localhost`, `PUBLIC_API_URL=http://127.0.0.1:<port>` |
| **Secrets** | `JWT_SECRET`, `ENCRYPTION_KEY` generated on first run, stored in Windows Credential Manager |
| **Database URL** | `postgresql://postgres:password@127.0.0.1:<pg_port>/innowit_one_local?schema=public` |
| **Health Endpoints** | `GET /health` (liveness), `GET /ready` (readiness + DB check) |
| **Shutdown** | SIGTERM handling (already implemented in `server/index.ts`) |

#### 4.2.3 Frontend (Embedded in Tauri)
| Property | Value |
|----------|-------|
| **Build Output** | `dist/` → embedded in Tauri binary via `tauri.conf.json` `frontendDist` |
| **API URL** | **Dynamic** — received from Rust via `backend-ready` event, not `VITE_API_URL` |
| **CSP** | Production strict (no `localhost` fallback) — configured in `tauri.conf.json` and `server/config/security.ts` |
| **WebSocket** | Connects to `ws://127.0.0.1:<backend_port>/socket.io/` |

#### 4.2.4 Tauri Rust Core (New Responsibilities)
| Responsibility | Implementation |
|----------------|----------------|
| **Port Allocation** | Scan for free ports in ranges at startup |
| **PostgreSQL Management** | Spawn `postgres` child process, monitor stdout/stderr, health check via TCP connect |
| **Migration Runner** | Execute `prisma migrate deploy` (bundled in backend sidecar or separate CLI sidecar) |
| **Backend Management** | Spawn `innowit-backend.exe` child process with env vars, monitor `/ready` |
| **Config Persistence** | Write/read `%APPDATA%\Innowit One\config.json` (ports, version, update channel) |
| **Frontend Communication** | Emit `backend-ready` event with `{ apiUrl, wsUrl }`; listen for `shutdown` from frontend |
| **Graceful Shutdown** | On `Quit` menu: SIGTERM backend → wait → SIGTERM PostgreSQL |
| **Crash Recovery** | On startup: check for orphaned processes (PID file), clean up |
| **Update Integration** | `tauri-plugin-updater` checks GitHub Releases, downloads MSI/NSIS, runs installer |

### 4.3 Startup Sequence (Detailed)

```
1. User launches "Innowit One" from Start Menu
   │
2. Tauri app starts (Rust)
   │
3. Read config from %APPDATA%\Innowit One\config.json
   │  - If missing: first-run mode
   │
4. Allocate ports:
   │  - pg_port = find_free_port(54320..54330)
   │  - api_port = find_free_port(3100..3200)
   │
5. FIRST RUN ONLY: Initialize PostgreSQL
   │  - Run: initdb -D %APPDATA%\Innowit One\database --auth=trust
   │  - Generate secure password, store in Credential Manager
   │  - Update postgresql.conf: listen_addresses='127.0.0.1', port=pg_port
   │
6. Start PostgreSQL
   │  - Spawn: postgres -D %APPDATA%\Innowit One\database -p pg_port
   │  - Wait: TCP connect to 127.0.0.1:pg_port (max 10s)
   │
7. Run Migrations
   │  - Set DATABASE_URL=postgresql://postgres:password@127.0.0.1:pg_port/innowit_one_local
   │  - Execute: prisma migrate deploy (via backend sidecar or migration CLI)
   │  - On failure: show error, offer retry/support
   │
8. Generate/Retrieve Secrets
   │  - JWT_SECRET: 32-char random, stored in Credential Manager
   │  - ENCRYPTION_KEY: 32-char random, stored in Credential Manager
   │
9. Start Express Backend
   │  - Spawn: innowit-backend.exe with env vars:
   │    PORT=api_port, HOST=127.0.0.1, DATABASE_URL=..., NODE_ENV=production,
   │    JWT_SECRET=..., ENCRYPTION_KEY=..., FRONTEND_URL=tauri://localhost,
   │    PUBLIC_API_URL=http://127.0.0.1:api_port
   │  - Poll: GET http://127.0.0.1:api_port/ready (max 30s, 500ms interval)
   │  - On success: parse { status: "ready", database: "connected" }
   │
10. Emit `backend-ready` event to frontend
    │  - Payload: { apiUrl: "http://127.0.0.1:api_port", wsUrl: "ws://127.0.0.1:api_port" }
    │
11. Frontend loads, connects to API, shows sign-in screen
    │
12. User signs in → workspace functional
```

**Estimated Cold Start Time:** 15-25 seconds (target ≤ 30s)
- PostgreSQL initdb (first run only): ~3-5s
- PostgreSQL startup: ~2-3s
- Migrations: ~5-10s (depends on schema size)
- Backend startup: ~2-3s
- Frontend load: ~1-2s

**Warm Start (tray → window):** < 3 seconds (all processes running)

### 4.4 Configuration Management

#### 4.4.1 Runtime Config (`%APPDATA%\Innowit One\config.json`)
```json
{
  "version": "1.0.0",
  "postgresPort": 54321,
  "apiPort": 3101,
  "databaseName": "innowit_one_local",
  "updateChannel": "stable",
  "firstRunCompleted": true,
  "createdAt": "2026-12-03T10:00:00Z"
}
```

#### 4.4.2 Secrets (Windows Credential Manager)
| Credential | Key | Storage |
|------------|-----|---------|
| PostgreSQL Password | `InnowitOne/PostgreSQL/Password` | Credential Manager (DPAPI) |
| JWT Secret | `InnowitOne/JWT/Secret` | Credential Manager (DPAPI) |
| Encryption Key | `InnowitOne/Encryption/Key` | Credential Manager (DPAPI) |
| eTIMS Credentials | `InnowitOne/ETIMS/*` | Credential Manager (DPAPI) |

#### 4.4.3 Build-Time Configuration
| File | Environment | Key Settings |
|------|-------------|--------------|
| `tauri.conf.json` | Production | `frontendDist: "../dist"`, CSP without localhost, `bundle.targets: ["msi", "nsis"]` |
| `tsconfig.server.json` | Production | `module: "CommonJS"`, `outDir: "./dist/server"` |
| `server/config/security.ts` | Production | `buildHelmetOptions('production', frontendUrl, apiUrl)` — strict CSP |
| `package.json` | Production | `server:build` emits `dist/server/package.json` with `"type": "commonjs"` |

---

## 5. Alternatives Considered & Rejected

### 5.1 SQLite Instead of PostgreSQL
**Pros:** Zero-install database, single file, simpler deployment
**Cons:** 
- Schema migration required (PostgreSQL-specific: enums, JSONB, advisory locks, `FOR SHARE`/`FOR UPDATE`)
- Prisma SQLite provider has limitations vs PostgreSQL
- Concurrent connection handling different
- Would require maintaining dual schema or runtime provider switching
**Verdict:** Too risky for current milestone. Revisit for "Lite" edition.

### 5.2 Docker/Podman Desktop
**Pros:** Consistent environment, easy PostgreSQL
**Cons:** 
- Requires Docker Desktop installation (~400 MB, WSL2, virtualization)
- Not "install, open, use" for non-technical users
- Resource overhead significant
**Verdict:** Unacceptable for target customer.

### 5.3 Bun/Node.js Compiled Binary (without SEA)
**Pros:** Simpler than SEA
**Cons:** 
- `pkg`/`vercel/pkg` unmaintained
- `bun build --compile` not fully compatible with all Node.js APIs (Socket.IO, Prisma)
**Verdict:** SEA is the only supported path forward.

### 5.4 Hosted Backend with Local Fallback
**Pros:** Best of both worlds
**Cons:** 
- Dual code paths, sync complexity
- Still requires account provisioning for hosted mode
- Exceeds scope
**Verdict:** Defer to Phase 2.

---

## 6. Operational Costs & Trade-offs

| Factor | Model 1 (Local) | Model 2 (Hosted) | Model 3 (Hybrid) |
|--------|-----------------|------------------|------------------|
| **Installer Size** | ~180 MB | ~15 MB | ~180 MB |
| **RAM (Idle)** | ~400 MB | ~150 MB | ~400 MB |
| **RAM (Active)** | ~800 MB | ~200 MB | ~800 MB |
| **Disk (Install)** | ~500 MB | ~50 MB | ~500 MB |
| **Disk (Data)** | ~100 MB+ | ~10 MB (cache) | ~100 MB+ |
| **CPU (Idle)** | Low (PostgreSQL + Node.js) | Minimal | Low |
| **Internet Required** | No (updates only) | Yes (always) | No (core), Yes (sync) |
| **Ongoing Vendor Cost** | $0 | $50-500+/month/customer | $10-100+/month/customer |
| **Data Residency** | Customer premises | Vendor cloud | Customer premises (primary) |
| **Offline Support** | Full | None | Full |
| **Upgrade Complexity** | High (migrations, data) | Low (backend independent) | Very High |
| **Support Burden** | Local logs, remote desktop | Centralized logs | Both |

**Trade-off Acceptance:** Model 1's larger installer and memory footprint are acceptable for a business application targeting Windows PCs with 8+ GB RAM. The zero-configuration experience and data sovereignty are decisive for the Kenyan SMB market.

---

## 7. Security Implications

### 7.1 Attack Surface (Model 1)
| Component | Exposure | Mitigation |
|-----------|----------|------------|
| PostgreSQL | 127.0.0.1:dynamic_port | Loopback only, no external bind, trust auth only for local |
| Express Backend | 127.0.0.1:dynamic_port | Loopback only, Helmet CSP, rate limiting, JWT auth |
| Tauri IPC | Internal | Context isolation, capability-based permissions |
| WebView2 | Renderer process | Same-origin policy, CSP enforced |

### 7.2 Secrets Handling
- **No secrets in installer:** All secrets generated on first run
- **Windows Credential Manager:** DPAPI-encrypted, user-scoped
- **No plaintext in config files:** Config stores only ports and metadata
- **Code signing:** Required for production (SmartScreen, tamper evidence)

### 7.3 Compliance (Kenya)
- **Data Residency:** ✅ All financial/tax data stays on customer machine
- **eTIMS Integration:** ✅ Local sandbox mode default, production switch requires Super Admin
- **Audit Trail:** ✅ Immutable audit log in local database

---

## 8. Production Infrastructure Dependencies

**The following require explicit user authorization before action:**

| Dependency | Description | Authorization Required |
|------------|-------------|------------------------|
| **Code Signing Certificate** | EV Authenticode for MSI/NSIS/executables | User to provide or approve purchase |
| **Update Server** | GitHub Releases or custom endpoint for `tauri-plugin-updater` | User to configure repository/secrets |
| **Production PostgreSQL** | If hybrid model adopted later | Separate project |
| **Telemetry/Crash Reporting** | Optional Sentry/PostHog integration | Opt-in, privacy policy |

**Current Implementation Requires NO Production Infrastructure Changes.**

---

## 9. Implementation Phases

### Phase 1: Foundation (Week 1-2)
- [ ] Portable PostgreSQL acquisition and packaging
- [ ] Backend SEA compilation pipeline
- [ ] Tauri sidecar manager (Rust) — port allocation, process spawning
- [ ] Config persistence (AppData)
- [ ] First-run initialization flow

### Phase 2: Integration (Week 2-3)
- [ ] Migration runner integration
- [ ] Health monitoring and frontend communication
- [ ] Graceful shutdown and crash recovery
- [ ] CSP hardening (remove localhost from Tauri CSP)
- [ ] Dynamic API URL injection in frontend

### Phase 3: Installer & Distribution (Week 3)
- [ ] Update `tauri.conf.json` for sidecar bundling
- [ ] MSI/NSIS with PostgreSQL binaries + backend sidecar
- [ ] Code signing pipeline (when certificate available)
- [ ] Updater integration

### Phase 4: Testing & Verification (Week 4)
- [ ] Clean VM testing (UAT-01 through UAT-10)
- [ ] Performance benchmarking
- [ ] Antigravity independent verification
- [ ] Documentation and handover

---

## 10. Risk Assessment & Mitigation

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Portable PostgreSQL compatibility issues | Medium | High | Test on Windows 10/11, multiple locales; vendor-supported portable build |
| SEA compilation failures (Prisma, Socket.IO) | Medium | High | Prototype early; fallback to `esbuild` + external Node.js if SEA fails |
| Port conflicts on customer machines | Low | Medium | Dynamic allocation + retry logic; configurable ranges |
| Migration failures on upgrade | Low | High | Idempotent `migrate deploy`; pre-migration backup; rollback procedure |
| Antivirus false positives (sidecar processes) | Medium | Medium | Code signing; allowlist documentation; digital signature verification |
| Installer size > 200 MB | Low | Medium | Optimize PostgreSQL build (strip docs, unused extensions); compress |
| Startup time > 30s | Medium | Medium | Parallelize PostgreSQL startup + migration prep; async frontend load |

---

## 11. Decision Record

**Decision:** Adopt **Model 1 — Locally Managed Backend and Database** with Portable PostgreSQL and Node.js SEA Backend Sidecar.

**Rationale:**
1. Only model satisfying "Install, Open, Use" for non-technical customers
2. Preserves existing PostgreSQL + Prisma + Express investment
3. Full data sovereignty — critical for Kenyan financial/tax compliance
4. Works 100% offline — no internet dependency for core operations
5. No ongoing vendor infrastructure costs
6. Tauri 2 sidecar architecture designed for this exact pattern

**Authorization Boundary:** This decision requires **no production infrastructure changes**. All implementation occurs in the development repository. Production deployment requires only code signing certificate and update server configuration (separate authorization).

---

## 12. Next Steps

1. **User Approval:** Confirm architecture decision before implementation begins
2. **Prototype:** Build minimal Tauri + PostgreSQL + Backend sidecar proof-of-concept
3. **Validate:** Verify SEA compilation works with current Express + Prisma + Socket.IO stack
4. **Estimate:** Refine timeline based on prototype results
5. **Execute:** Begin Phase 1 implementation upon approval

---

**Document Status:** Ready for review and approval.  
**Next Document:** `docs/INSTALL-OPEN-USE-IMPLEMENTATION-REPORT.md` (created during implementation)  
**Verification Document:** `docs/INSTALL-OPEN-USE-INDEPENDENT-VERIFICATION.md` (created by Antigravity post-implementation)