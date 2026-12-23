# DEF-018 — Product Identity & Version Evidence

**Milestone:** IOU-STARTUP-003  
**Verifier:** Antigravity  
**Date:** 2026-12-13  

## 1. Assertion
User-facing identity consistently reads **Innowit One Business Suite**, conflicting obsolete product labels are absent from verified application surfaces, and displayed version matches actual packaged application and installer metadata.

## 2. Verification Procedure & Observed Result
1. **Metadata & lockstep script:** `node scripts/verify-app-version.mjs` exited `0` (`package.json: 1.0.0`, `src-tauri/Cargo.toml: 1.0.0`, `src-tauri/tauri.conf.json: 1.0.0`).
2. **Source grep:** Zero occurrences of `Business Operating System` or `Workspace OS` in `src/`, `index.html`, `metadata.json`, or `src-tauri/tauri.conf.json`.
3. **Live installed app (`verify_iou3.mjs`, `screenshots/iou3-01-signin.png`):**
   - `document.title` on Sign-In and authenticated shell: `"Innowit One Business Suite"`.
   - Sign-In copy displays `BUSINESS SUITE` and `v1.0.0 · Kenya · Local deployment`.
   - `hasObsoleteBOS: false`, `hasObsoleteWorkspaceOS: false`.
   - Installer artifacts carry version `1.0.0` (`Innowit One_1.0.0_x64_en-US.msi`, `Innowit One_1.0.0_x64-setup.exe`).

## 3. Verdict
- **Verdict:** **PASS**
- **Remaining gate:** None.
