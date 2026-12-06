# Repeatable Route & Viewport QA Sweep (`scripts/qa-route-sweep.mjs`)

## Purpose

Exercises all **33 application paths** across **3 viewport configurations** (**99 test cases**) in a real headless Chromium browser via `playwright-core`, capturing actual browser `/api/*` network requests, HTTP status codes, initial `429` rate-limit responses, bounded `Retry-After` retries, console/page errors, visible error banners, and Accounting/Finance screenshots.

## Prerequisites

1. Node.js 20+ and repository dependencies installed (`npm install`, including `playwright-core` in `devDependencies`).
2. Local Chromium, Google Chrome, or Microsoft Edge available (auto-detected from `%LOCALAPPDATA%\ms-playwright` or standard Windows browser paths, or override via `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`).
3. Isolated PostgreSQL test database (e.g. `innowit_one_phase5_test`) seeded with `prisma/seed.ts`:
   ```powershell
   $env:DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/innowit_one_phase5_test?schema=public"
   npx tsx prisma/seed.ts
   ```

## Exact Execution Command

```powershell
$env:DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/innowit_one_phase5_test?schema=public"
node scripts/qa-route-sweep.mjs
```

### Optional Environment Variables

- `QA_OUTPUT_DIR`: Output directory for `results.json`, `SUMMARY.md`, and `screenshots/` (default: `docs/qa-evidence/round3`).
- `QA_API_URL` / `QA_APP_URL`: Point at already-running servers instead of spawning isolated test instances.
- `QA_ADMIN_EMAIL` / `QA_ADMIN_PASSWORD`: Login credentials (default: `admin@innowit.ke` / `DemoUser#2026`).
- `QA_CAPTURE_ALL=1`: Capture screenshots for all 99 cases instead of Accounting/Finance routes only.

## Fail-Closed Guarantees

1. **Production DB protection:** Refuses to run if `DATABASE_URL` is missing, invalid, or targets `innowit_one`.
2. **Completeness:** Fails if fewer than 99 cases (`33 paths x 3 viewports`) are recorded.
3. **Network instrumentation:** Fails if `totalApiCalls === 0` or any `/accounting/*` route records `apiCalls <= 0`.
4. **No concealed defects:** Fails if any case has API failures, initial `429` responses, console/page errors, or visible error banners while `defects` is empty.
5. **Historical preservation:** Never overwrites `docs/qa-evidence/round2/results.json`.
