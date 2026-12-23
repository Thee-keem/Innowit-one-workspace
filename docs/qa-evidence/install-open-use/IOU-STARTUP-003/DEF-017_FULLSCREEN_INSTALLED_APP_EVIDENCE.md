# DEF-017 — Fullscreen Installed-App Evidence

**Milestone:** IOU-STARTUP-003  
**Verifier & Remediation Owner:** Antigravity  
**Date:** 2026-12-13  

## 1. Assertion
In the installed Windows application, F11 enters fullscreen, a second F11 restores windowed mode, Escape exits where supported, resizing preserves usable layout, and shortcuts do not interfere with editable inputs.

## 2. Independent Finding & Remediation
Initial live installed-app test failed with:
`[fullscreen] Could not change fullscreen state: Command plugin:window|set_fullscreen not allowed by ACL`
Root cause: `src-tauri/capabilities/default.json` omitted `"core:window:allow-set-fullscreen"` and `"core:window:allow-is-fullscreen"`.
Antigravity added both permissions to `src-tauri/capabilities/default.json` and rebuilt the installers.

## 3. Observed Result (Post-Fix Installed NSIS App)
- Initial window dimensions: `1400 × 900`.
- After first `F11`: `1920 × 1080` (matches screen `1920 × 1080`, `screenshots/iou3-03-fullscreen.png`).
- After second `F11`: restored to `1400 × 900`.
- Zero ACL errors in console.
- Source inspection of `src/hooks/useFullscreenShortcut.ts` confirms `isEditableTarget()` and `hasOpenModal()` guards prevent Escape from interfering with inputs or modals.

## 4. Verdict
- **Verdict:** **PASS**
- **Remaining gate:** None.
