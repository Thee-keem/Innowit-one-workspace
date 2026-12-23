# Artifact Hashes & Identity Evidence

Generated: 2026-12-07
Repository: `C:/Users/thee-keem/Projects/Innowit-one-workspace`
HEAD: `eb56b56d3b94a55b7de502fd0ad5659af57644e0` (`work/innowit-one-build`)

## Installer artifacts

| Artifact | Bytes | SHA-256 | Signature | Last write |
|---|---:|---|---|---|
| `src-tauri/target/release/bundle/msi/Innowit One_1.0.0_x64_en-US.msi` | 61,004,312 | `4523C761BDA407C03CB23207996EDAB293CBB5729684D11FB04BAE654C8478A4` | NotSigned | 2026-12-06 21:33:41 |
| `src-tauri/target/release/bundle/nsis/Innowit One_1.0.0_x64-setup.exe` | 39,912,226 | `3945E7F84461A4FAC41E8D1C22FC99477E4AC74C171A87834ED3CED03DBB5E09` | NotSigned | 2026-12-06 21:36:21 |

Product / file version: `1.0.0` (`Innowit One`).

## Historical reference (NOT current)

```
MSI  3b10c17709e59a85b85a3f91f78b38630a42a27f18c39b23dd3b3cc8099a3bc2
NSIS 1f1d984e995c7eb091f44528c8390c5c00fa980cd40985906828feb8f89c18d9
```

## Backend sidecar identity — decisive evidence

| File | Bytes | SHA-256 |
|---|---:|---|
| `src-tauri/sidecars/innowit-backend.exe` | 100,097,864 | `14319838B3F355E0398C13569A90270BCE4FC68F25189F58C59B03DADAE0E6D5` |
| `C:\Program Files\nodejs\node.exe` | 100,097,864 | `14319838B3F355E0398C13569A90270BCE4FC68F25189F58C59B03DADAE0E6D5` |

`innowit-backend.exe --version` → `v26.13.0`

**The two files are identical. The bundled backend is the Node.js runtime.**

## Sidecar staging anomaly

```
src-tauri/sidecars/innowit-backend.exe                                   100,097,864
src-tauri/sidecars/innowit-backend.exe-x86_64-pc-windows-msvc.exe        100,097,864
src-tauri/target/release/innowit-backend.exe.exe                         100,097,864
```

Installed name inside both packages: `innowit-backend.exe.exe`.

## PostgreSQL binaries bundled (identical set in MSI and NSIS)

| File | Bytes |
|---|---:|
| `postgresql/bin/initdb.exe` | 208,896 |
| `postgresql/bin/postgres.exe` | 8,450,560 |
| `postgresql/bin/pg_ctl.exe` | 122,368 |
| `postgresql/bin/pg_config.exe` | 82,432 |
| `postgresql/bin/libpq.dll` | 327,168 |
| `postgresql/bin/libssl-3-x64.dll` | 778,240 |
| `postgresql/bin/libcrypto-3-x64.dll` | 4,688,896 |
| `postgresql/bin/libxml2.dll` | 2,220,032 |
| `postgresql/bin/libxslt.dll` | 413,696 |
| `postgresql/bin/libwinpthread-1.dll` | 52,736 |
| `postgresql/bin/zlib1.dll` | 91,136 |

No `psql.exe`. PostgreSQL 16.4 share tree present (timezonesets, tsearch,
extension SQL) — consistent with PostgreSQL 16.4 Windows x64 portable.

## Absent from both payloads (required by the runtime design)

* `prisma-migrate.exe` — required by `sidecar.rs::run_migrations()` release path
* Prisma engine `query_engine-windows.dll.node`
* production `.env` / credentials / `DATABASE_URL` — correctly absent

## Reproduce

```powershell
Get-FileHash "src-tauri\target\release\bundle\msi\Innowit One_1.0.0_x64_en-US.msi" -Algorithm SHA256
Get-FileHash "src-tauri\target\release\bundle\nsis\Innowit One_1.0.0_x64-setup.exe" -Algorithm SHA256
Get-FileHash "src-tauri\sidecars\innowit-backend.exe" -Algorithm SHA256
Get-FileHash "C:\Program Files\nodejs\node.exe" -Algorithm SHA256
& "C:\Program Files\7-Zip\7z.exe" l "src-tauri\target\release\bundle\nsis\Innowit One_1.0.0_x64-setup.exe"
```
