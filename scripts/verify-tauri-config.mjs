#!/usr/bin/env node
/**
 * Tauri plugin config contract validator (gate IOU-STARTUP-001).
 *
 * Tauri deserializes `plugins.<name>` in src-tauri/tauri.conf.json into each
 * plugin's own config type before the app window is created. A shape mismatch
 * aborts startup with:
 *   PluginInitialization("<name>", "... invalid type: map, expected unit")
 *
 * The contracts below are taken from the exact crate versions resolved in
 * src-tauri/Cargo.lock:
 *   - tauri-plugin-store 2.5.1        -> config type `()` (unit)
 *   - tauri-plugin-dialog 2.8.4       -> config type `()` (unit)
 *   - tauri-plugin-notification 2.8.1 -> config type `()` (unit)
 *   - tauri-plugin-shell 2.6.0        -> `Option<Config { open: bool|string }>`
 *                                        with `deny_unknown_fields`
 *   - tauri-plugin-fs 2.7.1           -> `Option<Config { requireLiteralLeadingDot?,
 *                                        scopeDroppedPaths? }>` with `deny_unknown_fields`
 *   - tauri-plugin-updater 2.14.1     -> `Config { endpoints, pubkey, ... }`
 *
 * Exits 0 when every plugin config is accepted, 1 otherwise.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
// Optional argument lets tests point at a fixture; defaults to the shipped config.
const configPath = process.argv[2]
  ? resolve(process.cwd(), process.argv[2])
  : resolve(here, '..', 'src-tauri', 'tauri.conf.json');

/** Plugins whose Rust config type is the unit type. Any object value panics startup. */
const UNIT_CONFIG_PLUGINS = ['store', 'dialog', 'notification'];

/** Plugins that accept `null`/absent (Option<Config>) and their allowed keys. */
const OPTIONAL_OBJECT_CONFIG = {
  shell: { allow: ['open'] },
  fs: { allow: ['requireLiteralLeadingDot', 'scopeDroppedPaths'] },
};

/** Plugins with a required object shape. */
const OBJECT_CONFIG = {
  updater: {
    allow: [
      'dangerousInsecureTransportProtocol',
      'dangerousAcceptInvalidCerts',
      'dangerousAcceptInvalidHostnames',
      'endpoints',
      'pubkey',
      'requireSignedVersion',
      'allowDowngrades',
      'windows',
      'dangerous-insecure-transport-protocol',
      'dangerous-accept-invalid-certs',
      'dangerous-accept-invalid-hostnames',
      'require-signed-version',
      'allow-downgrades',
    ],
    required: ['pubkey'],
  },
};

const failures = [];

function fail(message) {
  failures.push(message);
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

let raw;
try {
  raw = readFileSync(configPath, 'utf8');
} catch (error) {
  console.error(`FAIL cannot read ${configPath}: ${error.message}`);
  process.exit(1);
}

let config;
try {
  config = JSON.parse(raw);
} catch (error) {
  console.error(`FAIL ${configPath} is not valid JSON: ${error.message}`);
  process.exit(1);
}

const plugins = config.plugins ?? {};
if (!isPlainObject(plugins)) {
  fail('`plugins` must be an object');
}

// 1. Unit-config plugins must be absent or explicitly null.
for (const name of UNIT_CONFIG_PLUGINS) {
  if (!(name in plugins)) continue;
  const value = plugins[name];
  if (value !== null) {
    fail(
      `plugins.${name} is ${JSON.stringify(value)} but tauri-plugin-${name} expects the unit type; ` +
        `omit the key or set it to null (object values panic startup with "invalid type: map, expected unit")`,
    );
  }
}

// 2. Optional object configs: must be object/null, no unknown keys.
for (const [name, rule] of Object.entries(OPTIONAL_OBJECT_CONFIG)) {
  if (!(name in plugins)) continue;
  const value = plugins[name];
  if (value === null) continue;
  if (!isPlainObject(value)) {
    fail(`plugins.${name} must be an object or null`);
    continue;
  }
  for (const key of Object.keys(value)) {
    if (!rule.allow.includes(key)) {
      fail(
        `plugins.${name}.${key} is not part of tauri-plugin-${name}'s Config; ` +
          `allowed keys: ${rule.allow.join(', ')} (unknown fields are rejected at startup)`,
      );
    }
  }
}

// 3. Required object configs.
for (const [name, rule] of Object.entries(OBJECT_CONFIG)) {
  if (!(name in plugins)) continue;
  const value = plugins[name];
  if (!isPlainObject(value)) {
    fail(`plugins.${name} must be an object`);
    continue;
  }
  for (const key of Object.keys(value)) {
    if (!rule.allow.includes(key)) {
      fail(`plugins.${name}.${key} is not recognised by tauri-plugin-${name}'s Config`);
    }
  }
  for (const key of rule.required) {
    if (!(key in value)) {
      fail(`plugins.${name}.${key} is required by tauri-plugin-${name}'s Config`);
    }
  }
}

// 4. Targeted shape checks for the keys this app actually sets.
if (isPlainObject(plugins.shell) && 'open' in plugins.shell) {
  const open = plugins.shell.open;
  const ok = typeof open === 'boolean' || typeof open === 'string';
  if (!ok) fail('plugins.shell.open must be a boolean (or a regex string)');
}
if (isPlainObject(plugins.fs) && 'scopeDroppedPaths' in plugins.fs) {
  if (typeof plugins.fs.scopeDroppedPaths !== 'boolean') {
    fail('plugins.fs.scopeDroppedPaths must be a boolean');
  }
}
if (isPlainObject(plugins.updater)) {
  if ('endpoints' in plugins.updater) {
    const endpoints = plugins.updater.endpoints;
    if (!Array.isArray(endpoints) || endpoints.some((e) => typeof e !== 'string')) {
      fail('plugins.updater.endpoints must be an array of URL strings');
    } else {
      for (const endpoint of endpoints) {
        if (!/^https:\/\//i.test(endpoint)) {
          fail(`plugins.updater.endpoints entry must be https (got ${endpoint})`);
        }
      }
    }
  }
  if ('pubkey' in plugins.updater && typeof plugins.updater.pubkey !== 'string') {
    fail('plugins.updater.pubkey must be a string');
  }
}

if (failures.length > 0) {
  console.error('FAIL tauri plugin config contract violations:');
  for (const message of failures) console.error(`  - ${message}`);
  process.exit(1);
}

const configured = Object.keys(plugins);
console.log(
  `PASS tauri plugin config contract (${configured.length} configured: ${configured.join(', ') || 'none'})`,
);
