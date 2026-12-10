# Innowit One — Install-Open-Use UAT Results

> **Supersedes** the 2026-12-06 draft. UAT remains BLOCKED, but for two
> independent reasons now: (a) no clean Windows target exists on this host,
> and (b) the current installers are statically proven non-functional. A
> blocked UAT must not be confused with a pass or a fail.

**Generated:** 2026-12-07
**Milestone:** Windows Installer Refresh & Clean-Machine Acceptance
**Branch / HEAD:** `work/innowit-one-build` @ `eb56b56d3b94a55b7de502fd0ad5659af57644e0`
**Environment:** Windows 11 IoT Enterprise LTSC 26100 (host), x64
**Verdict:** `UAT BLOCKED — ENVIRONMENT OR EVIDENCE UNAVAILABLE`

---

## 0. Update 2026-12-10 — user-confirmed second physical clean Windows machine

The user has directly confirmed that Innowit One was installed and launched on a
**second physical clean Windows machine**, and that the local backend is
installed and running there. This is direct user-confirmed evidence, recorded at
the user's instruction.

| Dimension | Status | Basis |
|---|---|---|
| Clean installation on a second physical Windows machine (UAT-01) | **USER-CONFIRMED PASS** | User confirmation. Installer hash, hostname, Windows build, timestamp and logs were not captured. |
| First launch on that machine (UAT-02) | **USER-CONFIRMED PASS** | User confirmation that the application launches and runs. |
| Local backend installed and running (UAT-03) | **USER-CONFIRMED PASS** | User confirmation. No endpoint-level log captured. |
| Full functional acceptance on that machine (UAT-04..UAT-07) | **NOT EXECUTED / OUTSTANDING** | Not part of the user's confirmation. Outstanding application defects remain. |
| Custom VM / virtualization-based acceptance | **BLOCKED** | No virtualization-capable target (`VirtualizationFirmwareEnabled = False`). Separate reason; does not invalidate the physical-machine result. |

This does not clear the elevated MSI installation gate, does not close outstanding
functional defects, and does not grant release authorization. Section 3 below
retains the pre-confirmation matrix as historical record.


---

## 1. Why the UAT cannot be executed here

No clean Windows target can be created on this host. Evidence:

| Capability | Result |
|---|---|
| `Win32_Processor.VirtualizationFirmwareEnabled` | **False** |
| `Win32_Processor.SecondLevelAddressTranslationExtensions` | **False** |
| Hyper-V (`Microsoft-Hyper-V-All`) | not present |
| Windows Sandbox (`Containers-DisposableClientVM`) | not present; `WindowsSandbox.exe` absent |
| VirtualBox (`VBoxManage.exe`) | not installed |
| VMware (`vmrun.exe`) | not installed |
| QEMU (`qemu-system-x86_64.exe`) | not installed |
| Docker | not installed |
| WSL distributions | none installed (and WSL is Linux, not Windows) |

Hardware virtualization is disabled in firmware, so no hypervisor can be
enabled without a BIOS change. The host itself is a developer workstation
with Node.js, PostgreSQL tooling and build artifacts — it can never be a
"clean" baseline.

Per specification §8: *"If clean VM access is unavailable, do not claim
clean-machine acceptance. Complete all available packaging checks and mark VM
UAT as BLOCKED."* · §13: *"If clean VM access is unavailable, do not claim
clean-machine acceptance."*

## 2. Second, independent blocker: the installers are proven non-functional

Even with a clean VM, UAT-02..UAT-08 could not pass. Static analysis of both
installers shows:

* The bundled "backend" is the Node.js runtime, byte-identical to
  `node.exe` (`14319838…`), so no HTTP server exists (IOU-PKG-001).
* It is installed as `innowit-backend.exe.exe` while the app looks for
  `innowit-backend.exe` (IOU-PKG-002).
* No migration executable is bundled; startup bails before the backend
  (IOU-PKG-003).
* CSP `connect-src 'self'` blocks every call to the local API (IOU-FE-001).

Detailed evidence: `docs/INSTALLER-ARTIFACT-VERIFICATION.md`,
`docs/INSTALL-OPEN-USE-REMEDIATION-REGISTER.md`.

Running these installers on a clean machine would therefore produce a
*recorded failure*, not a pass. Recording that would still require a VM, so
the scenarios stay BLOCKED rather than being pre-judged as FAIL.

---

## 3. UAT scenario matrix

| UAT | Scenario | MSI | NSIS | Result | Blocking reason |
|---|---|---|---|---|---|
| **UAT-01** | Clean installation | — | — | ⛔ **BLOCKED** | No clean Windows target (IOU-UAT-001) |
| **UAT-02** | First launch | — | — | ⛔ **BLOCKED** | No clean target + IOU-PKG-001/003, IOU-FE-001 |
| **UAT-03** | Backend startup | — | — | ⛔ **BLOCKED** | No clean target + IOU-PKG-001/002 |
| **UAT-04** | Database connectivity | — | — | ⛔ **BLOCKED** | No clean target + IOU-PKG-003 |
| **UAT-05** | Authentication & RBAC | — | — | ⛔ **BLOCKED** | No clean target + backend unreachable |
| **UAT-06** | Core application usage | — | — | ⛔ **BLOCKED** | No clean target + backend unreachable |
| **UAT-07** | Restart & recovery | — | — | ⛔ **BLOCKED** | No clean target + IOU-BE-001 |
| **UAT-08** | Backend unavailable | — | — | ⛔ **BLOCKED** | No clean target; behaviour unobservable |
| **UAT-09** | Upgrade & data preservation | — | — | ⛔ **BLOCKED** | No trustworthy previous installer **and** no VM |
| **UAT-10** | Uninstall & data preservation | — | — | ⛔ **BLOCKED** | No clean target |

### Summary

* Total: 10
* PASS: **0**
* FAIL: **0** (none executed)
* BLOCKED: **10**

No timing figures are reported. The documented targets (<30 s first launch,
<3 s warm start) cannot be measured without a machine, and reporting
placeholders would be fabrication.

### UAT-09 note

No trustworthy previous installer exists for upgrade testing. The only two
artifacts on disk are the current 1.0.0 builds, which carry the same defects
and the same version. Using one as "old" and the other as "new" would be a
fabricated upgrade test, which §UAT-09 explicitly forbids.

---

## 4. What *was* verified (packaging-level, reproducible)

| Check | Result | Evidence file |
|---|---|---|
| MSI SHA-256 | `4523C761…C8478A4` | §Artifacts |
| NSIS SHA-256 | `3945E7F8…DBB5E09` | §Artifacts |
| Signature status | NotSigned (both) | `01-artifact-audit/ARTIFACT-HASHES.md` |
| MSI payload inventory | 1,427 files; PostgreSQL 16.4 + 4 app files | `01-artifact-audit/msi-payload-inventory.tsv` |
| NSIS payload inventory | 1,432 entries; PostgreSQL 16.4 + 3 app files | `01-artifact-audit/nsis-7z-list.txt` |
| MSI ↔ NSIS content equivalence | Equivalent (both defective) | `docs/INSTALLER-ARTIFACT-VERIFICATION.md` §3 |
| Backend binary identity | == `node.exe` (hash match) | `docs/INSTALL-OPEN-USE-REMEDIATION-REGISTER.md` |
| Server compiles (`server:build`) | ✅ `dist/server/index.js` 12,856 B | `01-artifact-audit/server-build-probe.log` |
| No `.env`/secrets in payload | ✅ | MSI + NSIS inventories |
| Toolchain available | node 26.13.0, npm 11.20.0, rustc 1.100.0, cargo 1.100.0 | `02-source-manifest/SOURCE-MANIFEST.md` |

---

## 5. Deferred, not waived — 30 × HTTP 400 query-validation defects

Unchanged. These eight defect classes remain **OPEN / DEFERRED / NOT WAIVED**
and are out of scope for this milestone. Where they affect UAT-06 workflows
(list pagination, enum filters), the limitation belongs to the eventual UAT
run and must be recorded accurately rather than masked. Full table:
`docs/INSTALL-OPEN-USE-REMEDIATION-REGISTER.md` §Deferred backlog.

---

## 6. Production database protection

* No installer test connected to any database (none executed).
* No local application launch was attempted, because this workspace's `.env`
  targets production `innowit_one`.
* No production credential, connection string or customer data is packaged
  (verified against both payload inventories).
* Packaged default database is `innowit_one_local`.
* `innowit_one` was not read, migrated, seeded, written or deleted.

---

## 7. Acceptance statement

Customer acceptance is **not** complete and must not be claimed. Per spec §15:

* `UAT BLOCKED — ENVIRONMENT OR EVIDENCE UNAVAILABLE` ⬅ current outcome
* `REMEDIATION BLOCKED` (backend artifact + migration mechanism unresolved)
* `CUSTOMER ACCEPTANCE COMPLETE` is **not** reached.

Independent verification (spec §13) is **PENDING** — the evidence package is
prepared at `docs/qa-evidence/install-open-use/VERIFICATION-PACKAGE.md`.
