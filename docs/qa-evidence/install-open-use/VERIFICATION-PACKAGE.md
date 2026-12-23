# Consolidated Verification Package — Install-Open-Use Milestone

**Purpose:** single read-only entry point for independent verification
(specification §13). Verifier should inspect artifacts and manifests directly
rather than trust these summaries.

**Milestone:** Windows Installer Refresh & Clean-Machine Acceptance
**Repository:** `C:/Users/thee-keem/Projects/Innowit-one-workspace`
**Branch:** `work/innowit-one-build`
**HEAD:** `eb56b56d3b94a55b7de502fd0ad5659af57644e0`
**Date:** 2026-12-07
**Claimed outcome:** `REMEDIATION BLOCKED — UAT BLOCKED`
**Customer acceptance:** NOT complete

---

## 1. Documents to read (in order)

| # | Document | Contents |
|---|---|---|
| 1 | `docs/INSTALL-OPEN-USE-REMEDIATION-REGISTER.md` | 11 numbered defects, severity, file refs, remedies |
| 2 | `docs/INSTALLER-ARTIFACT-VERIFICATION.md` | MSI/NSIS payload audit, startup path, gate table |
| 3 | `docs/INSTALL-OPEN-USE-UAT-RESULTS.md` | UAT-01..10 matrix, BLOCKED rationale, env evidence |
| 4 | `INNOWIT_ONE_MASTER_PROJECT_STATUS.md` | §"Windows Installer Refresh" — project-level status |

## 2. Reproducible evidence (this directory)

```
docs/qa-evidence/install-open-use/
├── 00-baseline/
│   ├── README.txt
│   ├── branch.txt                 branch name
│   ├── head-sha.txt               eb56b56…644e0
│   ├── status-short.txt           git status -sb at capture
│   ├── status-porcelain.txt       full porcelain v1
│   ├── modified-tracked.txt       9 files
│   ├── deleted-tracked.txt        (empty)
│   ├── untracked-files.txt        full untracked inventory
│   ├── diff-unstaged.patch        preserved user diff (9 files)
│   ├── diff-staged.patch          (empty — 0 staged)
│   ├── remotes.txt, branch-verbose.txt, log-15.txt
├── 01-artifact-audit/
│   ├── ARTIFACT-HASHES.md         installer + sidecar + node hashes
│   ├── nsis-7z-list.txt           full NSIS entry listing (1,432)
│   ├── msi-payload-inventory.tsv  full MSI payload listing (1,427)
│   ├── msi-payload-file-count.txt
│   ├── msi-admin-extract.log      msiexec /a verbose log
│   └── server-build-probe.log     `npm run server:build` output
├── 02-source-manifest/
│   ├── SOURCE-MANIFEST.md         HEAD, patch fingerprint, file hashes, toolchain
│   └── working-tree-tracked-changes.patch   sha256 8FB3BB6B…75D3
└── VERIFICATION-PACKAGE.md        (this file)
```

## 3. Five checks the verifier should run

1. **Backend identity.** Hash
   `src-tauri/sidecars/innowit-backend.exe` and
   `C:\Program Files\nodejs\node.exe`. They must match
   `14319838B3F355E0398C13569A90270BCE4FC68F25189F58C59B03DADAE0E6D5`, and
   `innowit-backend.exe --version` must print `v26.13.0`. Confirms the
   packaged backend contains no application.
2. **Installed sidecar name.** List the NSIS with 7-Zip and the MSI with
   `msiexec /a`. Both must show `innowit-backend.exe.exe`, never
   `innowit-backend.exe`.
3. **Migration executable.** Confirm neither payload contains
   `prisma-migrate.exe`, while `src-tauri/src/sidecar.rs::run_migrations()`
   requires it. Confirms startup cannot pass the migration gate.
4. **CSP.** Read `src-tauri/tauri.conf.json` → `app.security.csp` and confirm
   `connect-src 'self'` while `src/services/api/apiClient.ts` fetches
   `http://127.0.0.1:<port>`. Confirms the API is blocked.
5. **Environment.** Confirm
   `(Get-CimInstance Win32_Processor).VirtualizationFirmwareEnabled` is
   `False` and no hypervisor binaries exist. Confirms UAT is BLOCKED rather
   than skipped.

## 4. What is deliberately NOT claimed

* No clean-machine install, launch, backend, DB, auth, usage, restart,
  upgrade or uninstall result.
* No startup timing measurements.
* No rebuild of either installer in this session.
* No signature, no release, no push, no merge, no deploy.
* No fix to the deferred eight query-validation defect classes.

## 5. Guardrails respected

* `git reset --hard`, `git clean`, blanket checkout/add — not used.
* 9 modified tracked files and all untracked user work preserved untouched.
* No source file was modified by this milestone; only documentation and
  evidence files were added under `docs/`.
* `innowit_one` production database not contacted.
* No installer executed.

## 6. Verifier sign-off block

```
Independent verifier : ____________________________
Date                 : ____________________________
Verdict              : [ ] CONFIRMED   [ ] DISPUTED   [ ] PENDING
Notes                : ____________________________
```
