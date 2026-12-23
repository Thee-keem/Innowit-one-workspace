# Innowit One - Installer Source Manifest

Generated: 2026-12-07T00:29:49.7083052+03:00
Repository: C:/Users/thee-keem/Projects/Innowit-one-workspace
Branch: work/innowit-one-build
HEAD: eb56b56d3b94a55b7de502fd0ad5659af57644e0
Remote tracking: ## work/innowit-one-build...innowit/work/innowit-one-build
Staged changes: 0
Modified tracked: 9
Untracked files: 2896

## Tracked-file working-tree diff fingerprint
patch: docs/qa-evidence/install-open-use/02-source-manifest/working-tree-tracked-changes.patch
sha256: 8FB3BB6B991D9506C6FF398394A34C6B0423FF4F9844B0E76DD2D9E65FAC75D3

## Modified tracked files (uncommitted, preserved)
- INNOWIT_ONE_MASTER_PROJECT_STATUS.md
- package.json
- src-tauri/Cargo.lock
- src-tauri/Cargo.toml
- src-tauri/src/lib.rs
- src-tauri/tauri.conf.json
- src/main.tsx
- src/services/api/apiClient.ts
- tsconfig.json

## Key file hashes (SHA-256)
- `package.json` | 2671 bytes | 24C05709914EED489D0849C7BDA269DC83E30FA77CDA3B3D35D9D966AFBB7D65
- `package-lock.json` | 278125 bytes | 6F980B1F2A8E978776C6E450A62716149F3F8902C82C3E15C80051C40DB92035
- `tsconfig.json` | 643 bytes | 69F9A63575F8AC3327A923F92EE8D2E1B1E48654A07A6C66A182F86C848D3AF9
- `sea-config.json` | 370 bytes | FFD82827984B942FD6BC6B330AEE5B33A82ED18C5E5387AED52376665B93DC7D
- `start-server.cjs` | 286 bytes | E7C073D52B1FEA4D79457DD2A96C2833869AA73D8DB12CA3E2313FE67C98A2A9
- `src/main.tsx` | 317 bytes | F793C6E9E97347467F0844C9ED8EE5B4C668CA9313ACDB1E0638744EA5C27A73
- `src/bootstrap.ts` | 1548 bytes | 8D1691866F2D3A653B5F7CCD5C50621945B6B6FEE23ADDFF71B3CBE28428422C
- `src/services/api/apiClient.ts` | 74198 bytes | DC8AEFDC7D8814BE0DEDB136359D3F6F51B74AF37E572FDE7C0556D21FF86E2C
- `src-tauri/tauri.conf.json` | 2565 bytes | FF34DAAE53FD336C8CC7E04ADE28C85C3BBFBD09B748A99383CAFA79E661C151
- `src-tauri/Cargo.toml` | 1559 bytes | 05277C00D5833EAAB597916235315C76BE11B5A7EA7D1F05798249375CEBB0F6
- `src-tauri/Cargo.lock` | 170702 bytes | 06B4F76979850B6547866526537F1DC7B7B1CEE551AE3AC09FE4AF4716EAA813
- `src-tauri/src/lib.rs` | 9753 bytes | 5FEAB1B167D591226B4A30E5CF9D024A7E00F5CA2B03785CE209035520B26284
- `src-tauri/src/config.rs` | 5838 bytes | 03644381C0FE7B13E6311FDC13EC7E94EA671AA65E07222D60CABB5267A9A297
- `src-tauri/src/lifecycle.rs` | 6146 bytes | 04991309F8051C49B69313636ABE4E0B67EF53934CF15E5FB70EA7DF6E5B0280
- `src-tauri/src/secrets.rs` | 5207 bytes | 546D435F47AA4E5861842E97E36A130B93B97E32B93A4D86D06C4497EE9D52A8
- `src-tauri/src/sidecar.rs` | 13647 bytes | 215AF8A85528E86C5BFF870C7FC8FB80B475C65F3073335493F567C60B9953C3
- `scripts/build-sea.mjs` | 8683 bytes | E835DC2200C9EFA5D0E6AB9E8A2F47854C5520B25AA8F745B783B8AC87EAC6E2
- `scripts/build-backend.mjs` | 6744 bytes | D93BDF93E2978DF784E35B6864D81459248FC151A174D8DD9D40484F54002DE7
- `scripts/download-postgresql.ps1` | 4161 bytes | 3214DBC312C0811C0604083053D72B1CB8398833F9DAEF9A31BC8F3FF4630DC9
- `scripts/generate-wix-fragment.ps1` | 3595 bytes | D2A672C75D289CC0539C6C17F2F820CFB86E81496208891341FE729E934D8533
- `src-tauri/sidecars/innowit-backend.exe` | 100097864 bytes | 14319838B3F355E0398C13569A90270BCE4FC68F25189F58C59B03DADAE0E6D5
- `src-tauri/postgresql/bin/postgres.exe` | 8450560 bytes | 6F28ABDE379E7243037643943DF83DAB08D89E74694697849404500A927C5AD7
- `src-tauri/postgresql/bin/initdb.exe` | 208896 bytes | E85A7E0F6CAE27F02B407078E5A9676FF1D4A3FB929EDC9431488E01794A83B6
- `src-tauri/postgresql/bin/pg_ctl.exe` | 122368 bytes | 0685AA5B31C255DBC8C034D3B4B123C605FC1E5286465D6D25CBEB10D9FC26B3
- `prisma/schema.prisma` | 146390 bytes | 25258464DEEAE40AE5B1DBFA3F2E33AED8C8172788EDA13835B1CFCECEE2B424

## Toolchain
- node: v26.13.0
- npm: 11.20.0
- rustc: rustc 1.100.0 (0ef1bc386 2026-11-09)
- cargo: cargo 1.100.0 (3acc79c0c 2026-11-05)

## Documented build commands
1. npm ci  (or npm install)
2. npm run build            # vite -> dist/
3. npx tauri build --bundles msi,nsis
Backend sidecar (as configured): npm run backend:bundle  => npm run server:build && npm run backend:sea

## Prisma migrations present
- 0_init
- 20261118_phase2_collaboration
- 20261119_dm_direct_key
- 20261119_phase3_automation_rules
- 20261119_phase3_crm_domain
- 20261119_phase3_deal_closed_at
- 20261119_phase3_quotation_items
- 20261124_add_import_job
- 20261125_phase4_accounting_engine
- 20261125_phase4_audit_scope
- 20261125_phase4_posting_mappings
- 20261126_phase5_inventory
- 20261128_phase5_idempotency
- 20261202174517_add_sales_returns
- 20261203120000_add_hr_attendance_leave
