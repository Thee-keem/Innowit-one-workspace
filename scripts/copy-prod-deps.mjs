#!/usr/bin/env node
/**
 * Copy production dependencies to dist/server/node_modules
 * This ensures Prisma client and query engine are available for SEA bundling
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DIST_SERVER = path.resolve(PROJECT_ROOT, 'dist', 'server');
const NODE_MODULES_SRC = path.resolve(PROJECT_ROOT, 'node_modules');
const NODE_MODULES_DEST = path.resolve(DIST_SERVER, 'node_modules');

async function main() {
  console.log('[Copy Prod Deps] Copying production dependencies...');
  
  // Read package.json to get production dependencies
  const packageJsonPath = path.resolve(DIST_SERVER, 'package.json');
  if (!fs.existsSync(packageJsonPath)) {
    console.error('[Copy Prod Deps] ERROR: dist/server/package.json not found');
    process.exit(1);
  }
  
  const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  // The dist/server/package.json only has { type: "commonjs" }, so we need to read the root package.json
  const rootPkgPath = path.resolve(PROJECT_ROOT, 'package.json');
  const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8'));
  
  const prodDeps = new Set(Object.keys(rootPkg.dependencies || {}));
  
  // Critical modules that must be included (including Prisma)
  const criticalModules = new Set([
    '@prisma', '.prisma', 'bcryptjs', 'cookie-parser', 'cors', 'dotenv',
    'express', 'express-rate-limit', 'helmet', 'jsonwebtoken', 'socket.io',
    'zod', 'uuid', 'ws', 'bufferutil', 'utf-8-validate',
    '@aws-sdk', '@smithy', 'jose', 'ms', 'safe-buffer', 'base64-js',
    'cookie', 'debug', 'depd', 'destroy', 'ee-first', 'encodeurl',
    'escape-html', 'etag', 'finalhandler', 'fresh', 'http-errors',
    'ipaddr.js', 'media-typer', 'merge-descriptors', 'methods',
    'mime', 'mime-db', 'mime-types', 'ms', 'negotiator', 'object-assign',
    'on-finished', 'parseurl', 'path-to-regexp', 'proxy-addr', 'qs',
    'range-parser', 'safe-buffer', 'send', 'serve-static', 'setprototypeof',
    'statuses', 'toidentifier', 'type-is', 'unpipe', 'utils-merge',
    'vary', 'bytes', 'compressible', 'compression', 'content-disposition',
    'content-type', 'cookie-signature', 'raw-body', 'iconv-lite',
    'body-parser', 'multer', 'busboy', 'dicer', 'streamsearch',
    'formidable', 'hexoid', 'partysocket', 'engine.io', 'engine.io-parser',
    'socket.io-adapter', 'socket.io-parser', 'base64id',
    'jsonwebtoken', 'jwa', 'jws', 'ecdsa-sig-formatter',
    'bcryptjs', 'prismjs', 'long', 'protobufjs', '@protobufjs',
    'google-protobuf', '@grpc', 'grpc-tools', 'nice-grpc',
    '@opentelemetry', 'otel', 'prom-client', 'prometheus-api-metrics'
  ]);
  
  // Ensure destination exists
  fs.mkdirSync(NODE_MODULES_DEST, { recursive: true });
  
  let copied = 0;
  let skipped = 0;
  
  for (const entry of fs.readdirSync(NODE_MODULES_SRC, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    
    const name = entry.name;
    // Include if it's a production dependency or critical module
    if (prodDeps.has(name) || criticalModules.has(name) || name.startsWith('@')) {
      const srcPath = path.join(NODE_MODULES_SRC, name);
      const destPath = path.join(NODE_MODULES_DEST, name);
      
      try {
        copyDir(srcPath, destPath);
        copied++;
      } catch (err) {
        console.error(`[Copy Prod Deps] Failed to copy ${name}:`, err.message);
      }
    } else {
      skipped++;
    }
  }
  
  console.log(`[Copy Prod Deps] Copied ${copied} modules, skipped ${skipped} dev-only modules`);
  console.log('[Copy Prod Deps] Done!');
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

main().catch((err) => {
  console.error('[Copy Prod Deps] Fatal error:', err);
  process.exit(1);
});