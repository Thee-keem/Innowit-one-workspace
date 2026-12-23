# PRODUCT REQUIREMENT: INSTALL, OPEN, USE
## Innowit One — Customer-First Deployment Experience

**Version:** 1.0  
**Date:** 2026-12-03  
**Repository:** `C:/Users/thee-keem/Projects/Innowit-one-workspace`  
**Branch:** `work/innowit-one-build`  
**Status:** Authoritative scope and acceptance specification

---

## 1. Product Vision & Customer Experience

### 1.1 Vision Statement
Innowit One must be a **zero-configuration desktop application** that a non-technical customer can install, open, and use immediately—without installing development dependencies, opening terminals, configuring ports, editing environment files, creating databases, or understanding frontend/backend architecture.

### 1.2 Target Customer
- **Primary:** Small-to-medium business owners, accountants, operations managers in Kenya and East Africa
- **Technical proficiency:** Non-technical to semi-technical
- **Environment:** Windows 10/11 (primary), limited IT support
- **Expectation:** "Install like Office, open like Excel, use like a business tool"

### 1.3 Mandatory Experience Flow
```
Customer downloads installer
       ↓
Runs installer (MSI or NSIS) — standard Windows UX, no technical prompts
       ↓
Clicks "Innowit One" from Start Menu
       ↓
Application opens → shows loading state → presents sign-in screen
       ↓
Customer signs in with provisioned credentials
       ↓
Core workspace functions immediately (CRM, Accounting, Inventory, etc.)
```

**No step in this flow may require:**
- Terminal/command prompt usage
- Manual service startup (PostgreSQL, Node.js, backend API)
- Environment variable configuration
- Database creation or migration commands
- Port configuration or firewall rules
- Technical error interpretation

---

## 2. Functional Requirements

### 2.1 Installation (FR-INSTALL)
| ID | Requirement | Priority |
|----|-------------|----------|
| FR-INSTALL-01 | Windows MSI installer for managed/enterprise deployment | P0 |
| FR-INSTALL-02 | Windows NSIS installer for interactive user deployment | P0 |
| FR-INSTALL-03 | Install all required components: frontend assets, backend executable, database engine, runtime dependencies | P0 |
| FR-INSTALL-04 | Default installation to `%PROGRAMFILES%\Innowit One\` (MSI) or user-chosen path (NSIS) | P0 |
| FR-INSTALL-05 | Create Start Menu shortcuts and uninstall entry in Add/Remove Programs | P0 |
| FR-INSTALL-06 | Install WebView2 bootstrapper if not present (Tauri 2 default) | P0 |
| FR-INSTALL-07 | Support silent installation (`msiexec /qn`, NSIS `/S`) | P1 |
| FR-INSTALL-08 | Preserve customer data directory on upgrade (`%APPDATA%\Innowit One\` or `%LOCALAPPDATA%\Innowit One\`) | P0 |
| FR-INSTALL-09 | Do not delete customer data during uninstall without explicit, clearly communicated choice | P0 |

### 2.2 First Launch & Startup (FR-STARTUP)
| ID | Requirement | Priority |
|----|-------------|----------|
| FR-STARTUP-01 | Opening the desktop application initiates ALL required startup processes automatically | P0 |
| FR-STARTUP-02 | Database engine starts automatically (if locally managed) | P0 |
| FR-STARTUP-03 | Database initialization (schema creation, migrations) runs idempotently on first launch | P0 |
| FR-STARTUP-04 | Backend API server starts automatically | P0 |
| FR-STARTUP-05 | Frontend waits for backend `/ready` endpoint (HTTP 200, `database: "connected"`) before presenting functional workspace | P0 |
| FR-STARTUP-06 | Startup progress visible to customer (loading screen with meaningful messages) | P0 |
| FR-STARTUP-07 | Startup failures produce understandable customer-facing messages (not stack traces) | P0 |
| FR-STARTUP-08 | No manual terminal intervention required at any point | P0 |
| FR-STARTUP-09 | Application usable within 30 seconds on typical hardware (cold start) | P1 |
| FR-STARTUP-10 | Warm start (app already running in tray) < 3 seconds | P1 |

### 2.3 Database Provisioning & Connectivity (FR-DB)
| ID | Requirement | Priority |
|----|-------------|----------|
| FR-DB-01 | Database connectivity established automatically on startup | P0 |
| FR-DB-02 | Initial provisioning (cluster init, database creation, schema migration) handled safely | P0 |
| FR-DB-03 | Database initialization is idempotent (safe to run repeatedly) | P0 |
| FR-DB-04 | Existing customer data preserved during upgrades | P0 |
| FR-DB-05 | Production data cannot be accidentally replaced, reset, or silently targeted | P0 |
| FR-DB-06 | Test databases never used in production build; production databases never used in test builds | P0 |
| FR-DB-07 | Database credentials never embedded in distributable binaries | P0 |
| FR-DB-08 | Connection settings managed securely (OS credential store or encrypted config) | P1 |

### 2.4 Configuration & Security (FR-CONFIG)
| ID | Requirement | Priority |
|----|-------------|----------|
| FR-CONFIG-01 | Production configuration separated from development configuration | P0 |
| FR-CONFIG-02 | No development-only `localhost` assumptions in production application | P0 |
| FR-CONFIG-03 | No secrets embedded in distributable binaries | P0 |
| FR-CONFIG-04 | Connection settings managed securely | P0 |
| FR-CONFIG-05 | Missing/invalid configuration fails safely with clear message; never silently falls back to production credentials | P0 |
| FR-CONFIG-06 | CSP headers strict in production (no `unsafe-eval`, no wildcard `connect-src`) | P0 |
| FR-CONFIG-07 | Code signing for production distribution (SmartScreen reputation) | P1 |

### 2.5 Application Lifecycle (FR-LIFECYCLE)
| ID | Requirement | Priority |
|----|-------------|----------|
| FR-LIFECYCLE-01 | Backend and database processes terminate cleanly when application closes | P0 |
| FR-LIFECYCLE-02 | Tray minimize hides window, keeps services running | P1 |
| FR-LIFECYCLE-03 | Explicit "Quit" stops all managed services | P0 |
| FR-LIFECYCLE-04 | Crash recovery: orphaned processes cleaned up on next launch | P1 |
| FR-LIFECYCLE-05 | Logs accessible for diagnostics (rotated, size-limited) | P1 |

### 2.6 Updates & Upgrades (FR-UPDATE)
| ID | Requirement | Priority |
|----|-------------|----------|
| FR-UPDATE-01 | Application checks for updates on startup (configurable) | P1 |
| FR-UPDATE-02 | Update downloads and installs without destroying existing data | P0 |
| FR-UPDATE-03 | Database migrations run automatically as part of update | P0 |
| FR-UPDATE-04 | Rollback capability if update fails | P2 |
| FR-UPDATE-05 | Version compatibility checking before migration | P1 |

### 2.7 Offline & Network Failure Behaviour (FR-OFFLINE)
| ID | Requirement | Priority |
|----|-------------|----------|
| FR-OFFLINE-01 | Core functionality works offline (local database) | P0 |
| FR-OFFLINE-02 | Clear indication when backend unavailable | P0 |
| FR-OFFLINE-03 | Automatic reconnection when backend becomes available | P1 |
| FR-OFFLINE-04 | Queue outbound operations (eTIMS, sync) for retry when online | P1 |

### 2.8 Recovery & Diagnostics (FR-RECOVERY)
| ID | Requirement | Priority |
|----|-------------|----------|
| FR-RECOVERY-01 | "Repair" option in installer (reinstall binaries, preserve data) | P1 |
| FR-RECOVERY-02 | Diagnostic logging mode (accessible via Help menu) | P1 |
| FR-RECOVERY-03 | Database integrity check on startup (optional, configurable) | P2 |
| FR-RECOVERY-04 | Clear error messages with actionable guidance | P0 |

---

## 3. Non-Functional Requirements

### 3.1 Performance
| ID | Requirement | Target |
|----|-------------|--------|
| NFR-PERF-01 | Cold start (install → sign-in screen) | ≤ 30 seconds |
| NFR-PERF-02 | Warm start (tray → workspace) | ≤ 3 seconds |
| NFR-PERF-03 | Backend `/ready` response time | ≤ 500ms |
| NFR-PERF-04 | Installer size (MSI) | ≤ 150 MB |
| NFR-PERF-05 | Installer size (NSIS) | ≤ 100 MB |
| NFR-PERF-06 | Runtime memory (idle) | ≤ 500 MB |
| NFR-PERF-07 | Runtime memory (active workspace) | ≤ 1 GB |

### 3.2 Reliability
| ID | Requirement | Target |
|----|-------------|--------|
| NFR-REL-01 | Startup success rate (clean install) | ≥ 99% |
| NFR-REL-02 | Data preservation across upgrades | 100% |
| NFR-REL-03 | Crash-free sessions (24h) | ≥ 99.5% |
| NFR-REL-04 | Database corruption recovery | Automatic or guided repair |

### 3.3 Security
| ID | Requirement | Target |
|----|-------------|--------|
| NFR-SEC-01 | No plaintext secrets in installer or installed files | Verified |
| NFR-SEC-02 | Database encryption at rest (if local) | AES-256 or OS-level (BitLocker) |
| NFR-SEC-03 | TLS for all network communication (if hosted backend) | TLS 1.2+ |
| NFR-SEC-04 | Code-signed binaries (production) | Authenticode + timestamp |
| NFR-SEC-05 | RBAC and tenant isolation preserved from server | No regression |

### 3.4 Usability
| ID | Requirement | Target |
|----|-------------|--------|
| NFR-USE-01 | No technical jargon in user-facing messages | Verified |
| NFR-USE-02 | Loading states with progress indication | All startup phases |
| NFR-USE-03 | Error messages suggest next action | 100% |
| NFR-USE-04 | Accessibility (WCAG 2.1 AA) | Core flows |

---

## 4. Installation & First-Launch Requirements

### 4.1 Installer Behaviour
1. **MSI**: Standard Windows Installer UI, supports `/qn` silent, installs to `Program Files`, registers ARP entry
2. **NSIS**: Wizard-style UI, supports `/S` silent with `/D=path`, installs to user-chosen path
3. **Both**: Bundle WebView2 bootstrapper, create Start Menu folder "Innowit One", create uninstaller

### 4.2 First-Launch Sequence
```
1. Tauri app starts
2. Check if data directory exists (%APPDATA%\Innowit One\)
   - If not: create, initialize empty config
3. Start local PostgreSQL (sidecar/service)
   - Initialize cluster if first run
   - Start on dynamic port (e.g., 54320-54330 range)
4. Run Prisma migrations (idempotent)
   - `prisma migrate deploy` against local DB
5. Start Express backend (sidecar executable)
   - Connect to local PostgreSQL
   - Bind to 127.0.0.1:dynamic_port
6. Wait for backend `/ready` (polling, max 30s)
   - Show progress: "Starting database..." → "Running migrations..." → "Starting server..." → "Ready"
7. Load frontend, navigate to sign-in
8. On sign-in success → full workspace
```

### 4.3 Configuration Files
| File | Location | Purpose |
|------|----------|---------|
| `config.json` | `%APPDATA%\Innowit One\` | Runtime config: DB port, backend port, update channel |
| `database/` | `%APPDATA%\Innowit One\database\` | PostgreSQL data cluster (if portable) |
| `logs/` | `%APPDATA%\Innowit One\logs\` | Rotated application logs |
| `backend.exe` | `%PROGRAMFILES%\Innowit One\sidecars\` | Compiled Express backend |
| `postgresql/` | `%PROGRAMFILES%\Innowit One\postgresql\` | Portable PostgreSQL binaries |

---

## 5. Backend Lifecycle Management

### 5.1 Managed Processes
The Tauri app (Rust) owns the lifecycle of:
1. **PostgreSQL** (portable, started as child process)
2. **Express Backend** (compiled sidecar, started as child process)

### 5.2 Startup Orchestration (Rust)
```rust
// Pseudocode for Tauri setup hook
async fn manage_startup(app: &AppHandle) {
    // 1. Resolve ports (find free ports in range)
    let db_port = find_free_port(54320..54330)?;
    let api_port = find_free_port(3100..3200)?;
    
    // 2. Start PostgreSQL
    let pg = start_postgresql(db_port, data_dir)?;
    wait_for_pg_ready(db_port).await?;
    
    // 3. Run migrations
    run_migrations(db_port).await?;
    
    // 4. Start Express backend
    let backend = start_backend(api_port, db_port)?;
    wait_for_backend_ready(api_port).await?;
    
    // 5. Store ports in config for frontend
    save_config(Config { db_port, api_port }).await?;
    
    // 6. Emit "backend-ready" event to frontend
    app.emit("backend-ready", ApiConfig { base_url: format!("http://127.0.0.1:{}", api_port) })?;
}
```

### 5.3 Shutdown Orchestration
```rust
// On window close (if not minimizing to tray) or explicit Quit
async fn manage_shutdown() {
    backend_process.kill().await?;
    postgres_process.kill().await?;
}
```

### 5.4 Health Monitoring
- Frontend polls `/health` every 30s
- If backend unreachable: show "Reconnecting..." banner, retry with exponential backoff
- If PostgreSQL dies: attempt restart, show "Restoring connection..."

---

## 6. Database Provisioning & Connectivity

### 6.1 Local PostgreSQL Deployment
- **Distribution:** Portable PostgreSQL 16+ (Windows x64, ~80 MB)
- **Installation:** Extracted to `%PROGRAMFILES%\Innowit One\postgresql\` (read-only)
- **Data Directory:** `%APPDATA%\Innowit One\database\` (writable, preserved on upgrade)
- **Port:** Dynamic (54320-54330), stored in config
- **Authentication:** Local trust (no password for local connections), or generated secure password stored in Windows Credential Manager
- **Initialization:** `initdb` on first run, then `postgres -D data_dir -p port`

### 6.2 Migration Strategy
- **Tool:** `prisma migrate deploy` (production-safe, idempotent)
- **Execution:** Bundled as part of backend sidecar or separate migration sidecar
- **Timing:** After PostgreSQL ready, before backend starts
- **Safety:** 
  - Never `prisma migrate dev` in production build
  - Never `prisma db push` in production build
  - Pre-migration backup of data directory (optional, configurable)
  - Migration failure → clear error, no partial state

### 6.3 Data Preservation
- Data directory **never** removed by installer/uninstaller
- Upgrade: new binaries, existing data directory reused
- Migration: runs against existing data, additive only (per Prisma migrate deploy)
- Uninstall: **prompt** "Delete all business data?" with clear warning; default **No**

### 6.4 Production Safety
- Production database `innowit_one` **never** targeted by desktop app
- Desktop app uses exclusively local database (`innowit_one_local` or similar)
- No fallback to production `DATABASE_URL` if local config missing
- Environment separation enforced at build time (production build ≠ development build)

---

## 7. Offline & Network-Failure Behaviour

### 7.1 Fully Local Operation
- All core features (CRM, Accounting, Inventory, Procurement, HR, Collaboration) work offline
- Local PostgreSQL provides full ACID guarantees
- No mandatory cloud connectivity for core workflows

### 7.2 Deferred Operations
| Operation | Offline Behaviour |
|-----------|-------------------|
| eTIMS transmission | Queued locally, retried when online |
| Cloud backup (if configured) | Deferred, retried |
| License validation (if any) | Cached, grace period 30 days |
| Software updates | Checked on startup, downloaded when online |

### 7.3 Network Failure UX
- Non-intrusive banner: "Working offline — changes saved locally"
- Automatic reconnection attempts (exponential backoff: 5s, 10s, 30s, 60s...)
- On reconnect: "Connection restored" toast, flush queued operations

---

## 8. Application Updates & Upgrades

### 8.1 Update Architecture
- **Channel:** `stable` (default), `beta` (opt-in)
- **Mechanism:** Tauri Updater (`tauri-plugin-updater`) with GitHub Releases or custom endpoint
- **Artifacts:** MSI + NSIS differential updates (MSIX/APPX preferred for future)
- **Verification:** Code signature + SHA-256 checksum

### 8.2 Update Flow
1. App checks for updates on startup (background)
2. If available: download installer to temp directory
3. Verify signature and checksum
4. Prompt user: "Update available (v1.0.1). Install now?"
5. If yes: launch installer with `/quiet` (MSI) or `/S` (NSIS)
6. Installer runs `prisma migrate deploy` as part of upgrade
7. Restart application

### 8.3 Upgrade Safety
- Data directory untouched by installer
- Migrations run in transaction (where possible) or with rollback plan
- Pre-upgrade backup of data directory (configurable)
- Rollback: previous version installer + data directory restore

---

## 9. Recovery & Diagnostics

### 9.1 Diagnostic Features
- **Help → Diagnostics:** Opens log viewer (last 1000 lines, filterable)
- **Help → System Info:** Shows versions, ports, database status, config paths
- **Help → Repair:** Re-installs binaries, re-runs migrations, preserves data

### 9.2 Log Management
- **Location:** `%APPDATA%\Innowit One\logs\`
- **Rotation:** Daily, max 7 files, max 10 MB each
- **Levels:** ERROR, WARN, INFO, DEBUG (configurable)
- **Structured:** JSON lines for machine parsing

### 9.3 Common Failure Modes & Recovery
| Failure | Detection | Recovery |
|---------|-----------|----------|
| Port conflict | Backend `/ready` fails | Retry with new port |
| PostgreSQL won't start | `pg_ctl status` fails | Check logs, offer repair |
| Migration failed | `prisma migrate deploy` non-zero | Show error, offer support contact |
| Backend crash | Process exit detected | Auto-restart (max 3x), then show error |
| Database corruption | `CHECKSUM` mismatch | Restore from backup, or repair tool |

---

## 10. Security & Data Protection

### 10.1 Secrets Management
- **No secrets in binaries:** JWT_SECRET, ENCRYPTION_KEY generated on first run, stored in Windows Credential Manager
- **Database password:** Generated on first run, stored in Credential Manager
- **API keys (eTIMS, etc.):** Entered by admin in-app, stored encrypted (DPAPI)

### 10.2 Data Protection
- **At rest:** Rely on Windows BitLocker (standard on Windows 10/11 Pro/Enterprise)
- **In transit (local):** Loopback only (127.0.0.1), no TLS required for local
- **In transit (hosted):** TLS 1.2+ mandatory
- **Backup encryption:** If cloud backup enabled, encrypt before upload (AES-256-GCM)

### 10.3 Application Security
- **CSP:** Strict production CSP (no `unsafe-eval`, no wildcards)
- **Code signing:** Authenticode with EV certificate (production)
- **Auto-updater:** Signature verification mandatory
- **Sidecar integrity:** SHA-256 verified at startup

---

## 11. Measurable Acceptance Criteria (UAT)

| ID | Scenario | Expected Outcome | Verification Method |
|----|----------|------------------|---------------------|
| **UAT-01** | Clean installation on Windows 10/11 | Installation succeeds, shortcuts created, no errors | Manual test + installer logs |
| **UAT-02** | First launch after install | Application starts automatically, shows loading progress, reaches sign-in screen ≤ 30s | Manual test + stopwatch |
| **UAT-03** | Backend startup | Backend becomes ready without manual intervention, `/ready` returns HTTP 200 | Manual test + browser devtools network tab |
| **UAT-04** | Database connectivity | Application connects to its intended local database, migrations applied | Manual test + check data directory |
| **UAT-05** | Authentication | Customer can sign in with provisioned credentials | Manual test |
| **UAT-06** | Core application usage | Main workspace functions (CRM, Accounting, Inventory, etc.) | Manual test + acceptance gates |
| **UAT-07** | Application restart | Application works again without manual service startup | Manual test (close → open) |
| **UAT-08** | Backend unavailable | Graceful recovery or understandable error message | Kill backend process, observe UI |
| **UAT-09** | Application upgrade | Existing data preserved, migrations run automatically | Install v1.0.0 → install v1.0.1 → verify data |
| **UAT-10** | Uninstallation | Application removed safely without unintended customer-data deletion | Uninstall → check data directory exists |

### 11.1 Test Environment Requirements
- **Clean Windows VM:** Windows 10/11 (no dev tools, no PostgreSQL, no Node.js)
- **Test accounts:** Provisioned in test database (seeded on first migration)
- **Network:** Both online and offline test scenarios
- **Hardware:** Typical business laptop (8 GB RAM, SSD, 2+ cores)

### 11.2 Evidence Requirements
For each UAT scenario, record:
- ✅/❌ Pass/Fail
- Screenshot or screen recording
- Timing measurements (startup, response times)
- Error messages (if any)
- Log excerpts (diagnostic mode)

---

## 12. Circuit Breaker Conditions

**STOP implementation and report immediately if:**

1. Any operation risks modifying production database `innowit_one`
2. Existing customer data may be lost during install/upgrade/uninstall
3. Production credentials or secrets exposed in installer or binaries
4. Existing authentication, RBAC, tenant isolation, or application functionality regresses
5. A database migration could be applied to an unintended database
6. Selected deployment architecture requires unauthorized production infrastructure changes

---

## 13. Deliverables

1. `docs/PRODUCT_REQUIREMENT_INSTALL_OPEN_USE.md` (this document)
2. `docs/STARTUP-AND-DEPLOYMENT-ARCHITECTURE.md` (architecture assessment and decision)
3. `docs/INSTALL-OPEN-USE-IMPLEMENTATION-REPORT.md` (implementation evidence)
4. `docs/INSTALL-OPEN-USE-INDEPENDENT-VERIFICATION.md` (Antigravity verification)
5. `INNOWIT_ONE_MASTER_PROJECT_STATUS.md` (updated throughout)

---

## 14. Completion Criteria

**The milestone is COMPLETE only when:**

> **A non-technical customer receives Innowit One, installs it, opens it, signs in, and uses its core functionality without manually configuring or starting technical dependencies.**

**AND** the actual deployment environment has been independently verified by Antigravity.

**If production infrastructure provisioning remains outstanding, clearly distinguish implementation completion from production readiness. Do not declare a full PASS while mandatory customer acceptance tests remain unverified.**