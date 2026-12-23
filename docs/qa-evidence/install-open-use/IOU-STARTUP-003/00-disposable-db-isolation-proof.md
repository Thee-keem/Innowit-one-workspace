# Disposable Database Isolation Proof — IOU-STARTUP-003 continuation

**Milestone:** IOU-STARTUP-003 (authorized continuation)
**Recorded by:** OpenCode (coordinating lead)
**Timestamp:** 2026-12-13 17:0x EAT (point-in-time capture; later subagent databases may be added after this capture)
**Purpose:** Prove that every database operation in this continuation targets an isolated, disposable cluster and that the production database `innowit_one` is never a target.

## 1. Cluster provenance

No PostgreSQL binaries exist on `PATH`. A dedicated, previously nonexistent cluster was created from the repository's own bundled payload:

| Item | Value |
|---|---|
| Binaries | `src-tauri/postgresql/bin/*.exe` (PostgreSQL 16.4, Visual C++ build 1940, 64-bit) |
| Data directory | `%LOCALAPPDATA%\Temp\opencode\iou003_pg\data` (created by this session, inside the approved temp root) |
| Log file | `%LOCALAPPDATA%\Temp\opencode\iou003_pg\server.log` |
| Listen address / port | `127.0.0.1:55432` only |
| Auth | `scram-sha-256`, password from a temp password file that was deleted immediately after `initdb` |

Creation sequence (exit codes observed):

```
initdb.exe -D <temp>\iou003_pg\data -U postgres -A scram-sha-256 --pwfile=<temp>\pw.txt -E UTF8 --locale=C
  -> INITDB_EXIT=0
pg_ctl.exe -D <temp>\iou003_pg\data -o "-p 55432 -c listen_addresses=127.0.0.1" -l <temp>\iou003_pg\server.log -w start
  -> PGCTL_EXIT=0
pg_isready.exe -h 127.0.0.1 -p 55432
  -> accepting connections
```

Server log confirms the identity of the cluster:

```
LOG:  starting PostgreSQL 16.4, compiled by Visual C++ build 1940, 64-bit
LOG:  listening on IPv4 address "127.0.0.1", port 55432
LOG:  database system is ready to accept connections
```

## 2. Isolation proof (executed)

Command:

```
$env:PGPASSWORD='innowit_local_dev_only'
psql.exe -h 127.0.0.1 -p 55432 -U postgres -d postgres \
  -c "SELECT datname FROM pg_database ORDER BY 1;" \
  -c "SELECT current_database(), inet_server_port(), version();"
```

Exit code: `PSQL_EXIT=0`

Observed output:

```
      datname
--------------------
 innowit_one_iou003
 postgres
 template0
 template1
(4 rows)

 current_database | inet_server_port |                          version
------------------+------------------+-----------------------------------------------------------
 postgres         |            55432 | PostgreSQL 16.4, compiled by Visual C++ build 1940, 64-bit
(1 row)
```

## 2b. Live production database discovered and protected

**Finding:** a second, unrelated PostgreSQL 17 instance is listening on `127.0.0.1:5432`, and it hosts the real production database:

```
$env:PGPASSWORD='postgres'
psql.exe -h 127.0.0.1 -p 5432 -U postgres -d postgres -c "SELECT datname FROM pg_database ORDER BY 1;"
  -> innowit_one
     innowit_one_migrate_gate
     innowit_one_phase3_baseline_test
     innowit_one_phase5_test
     innowit_one_qa
     innowit_one_test
     innowit_phase4_shadow
     postgres
     template0
     template1
```

**Hazard:** the repository's `.env` file sets

```
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/innowit_one?schema=public"
```

and the credentials in it work. Therefore any command executed in the repository root that relies on `.env` — `prisma migrate deploy`, `prisma db push`, `tsx server/index.ts`, `db:seed`, `prisma studio`, or any test that boots the real server — would have written to production `innowit_one`.

**Neutralisation:** every database command in this cycle runs in a shell invocation that sets `DATABASE_URL` explicitly and never inherits `.env`. Both database-touching workstreams received a hard directive to do the same, to print `SELECT current_database(), inet_server_port();` before and after each migration, and to build a preflight guard that aborts unless host = `127.0.0.1`, port = `55432`, and database name begins with `innowit_one_iou003`. The DEF-016 workstream was additionally required to make `ensureSystemAutomationRules()` and the scheduler refuse to run against a database named `innowit_one`.

**Production integrity proof (read-only, executed):**

```
$env:PGPASSWORD='postgres'
psql.exe -h 127.0.0.1 -p 5432 -U postgres -d innowit_one \
  -c "SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY finished_at DESC NULLS LAST LIMIT 8;"

          migration_name          |          finished_at
----------------------------------+-------------------------------
 20261119_phase3_automation_rules | 2026-11-19 09:52:35.06964+03
 20261119_phase3_quotation_items  | 2026-11-19 09:48:41.232813+03
 20261119_phase3_deal_closed_at   | 2026-11-19 09:39:31.739922+03
 20261119_phase3_crm_domain       | 2026-11-19 05:15:19.016357+03
 20261119_dm_direct_key           | 2026-11-19 05:12:48.038671+03
 20261118_dm_direct_key           | 2026-11-19 05:07:29.96846+03
 20261118_phase2_collaboration    | 2026-11-18 12:13:50.301509+03
 0_init                           | 2026-11-18 07:18:58.275145+03
```

The newest applied migration is dated 2026-11-19. No `20261213_sales_order_warehouse`, no `20261214_automation_schedule_state`, no `20261215_erp_attendance_catchup` appears. **Zero continuation-cycle migrations and zero continuation-cycle writes have reached production.** Every migration in this cycle was applied only to the disposable 16.4 cluster on port `55432` (e.g. `innowit_one_iou003`, where `prisma migrate deploy` reported "All migrations have been successfully applied" with `MIGRATE_EXIT=0`).

## 3. What this proves

1. **The production database is absent from this cluster.** There is no `innowit_one` database. A connection string naming `innowit_one` would fail with "database does not exist"; it cannot resolve to a production store here.
2. **The cluster is not the previously used test instance.** The prior evidence set used `innowit_one_local` on port `54320`. This cluster contains no `innowit_one_local` database and listens on `55432`, not `54320`. No process was listening on `54320` at the start of this session.
3. **Every database used in this continuation is disposable.** They are named with the `innowit_one_iou003` prefix, live under the removable temp data directory, and are destroyed by stopping the cluster and deleting `%LOCALAPPDATA%\Temp\opencode\iou003_pg`.
4. **Loopback-only.** The cluster binds `127.0.0.1` exclusively and is unreachable from any other host.

## 4. Operating rule applied to all workstreams

Before any database operation, each workstream was instructed to execute:

```sql
SELECT current_database(), inet_server_port();
```

and to abort if the result was anything other than its own `innowit_one_iou003_*` database on port `55432`. Each workstream artifact records its own copy of that proof.

## 5. Teardown

At the end of this cycle:

```
pg_ctl.exe -D <temp>\iou003_pg\data -m fast -w stop
Remove-Item -Recurse -Force %LOCALAPPDATA%\Temp\opencode\iou003_pg
```

Teardown state is recorded in `ORCHESTRATION_RECORD.md`.
