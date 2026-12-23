#!/usr/bin/env node
/**
 * DEF-018 version authority check.
 *
 * Asserts that the three version-bearing manifests agree, so the version shown
 * in the UI (injected from package.json) always matches the version baked into
 * the Tauri installer.
 *
 * Usage: node scripts/verify-app-version.mjs
 * Exit 0 = consistent, exit 1 = mismatch (prints every disagreement).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf-8');

const pkgVersion = JSON.parse(read('package.json')).version;

const cargoToml = read('src-tauri/Cargo.toml');
const cargoVersion = cargoToml.match(/^\s*version\s*=\s*"([^"]+)"/m)?.[1];

const tauriConf = JSON.parse(read('src-tauri/tauri.conf.json'));
const tauriVersion = tauriConf.version;

const rows = [
  ['package.json', pkgVersion],
  ['src-tauri/Cargo.toml', cargoVersion],
  ['src-tauri/tauri.conf.json', tauriVersion],
];

let ok = true;
console.log('DEF-018 version sources:');
for (const [file, version] of rows) {
  const match = version === pkgVersion;
  if (!match) ok = false;
  console.log(`  ${match ? 'OK  ' : 'FAIL'} ${file}: ${version ?? '<missing>'}`);
}
console.log(`Authoritative (package.json): ${pkgVersion}`);

if (!ok) {
  console.error('\nVersion mismatch detected. Align all three manifests before packaging.');
  process.exit(1);
}
process.exit(0);
