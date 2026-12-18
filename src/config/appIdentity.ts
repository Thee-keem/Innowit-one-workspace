/**
 * Single authoritative product identity + version surface (DEF-018).
 *
 * The version string is injected at build time by Vite from `package.json`
 * (`__APP_VERSION__`). `package.json`, `src-tauri/Cargo.toml` and
 * `src-tauri/tauri.conf.json` are kept in lockstep by
 * `scripts/verify-app-version.mjs`, so the version rendered in the UI is
 * always the version carried by the packaged installer.
 */

export const APP_NAME = 'Innowit One Business Suite';
export const APP_SHORT_NAME = 'Innowit One';
export const APP_TAGLINE = 'Business Suite';

/** e.g. "v1.0.0" — sourced from package.json at build time. */
export const APP_VERSION_LABEL = `v${__APP_VERSION__}`;
export const APP_VERSION = __APP_VERSION__;
