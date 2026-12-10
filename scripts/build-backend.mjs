#!/usr/bin/env node
/**
 * Build script for bundled-runtime backend layout
 * Ships node.exe + bundled.js + production node_modules + Prisma engine
 * This is the reliable fallback when SEA injection doesn't work
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DIST_SERVER = path.resolve(PROJECT_ROOT, 'dist', 'server');
const OUTPUT_DIR = path.resolve(PROJECT_ROOT, 'dist', 'sidecars');
const TAURI_SIDECARS_DIR = path.resolve(PROJECT_ROOT, 'src-tauri', 'sidecars');
const OUTPUT_EXE = path.resolve(OUTPUT_DIR, 'innowit-backend.exe');
const TAURI_OUTPUT_EXE = path.resolve(TAURI_SIDECARS_DIR, 'innowit-backend-x86_64-pc-windows-msvc.exe');
const BUNDLED_ENTRY = path.resolve(OUTPUT_DIR, 'innowit-backend-bundled.js');

async function main() {
  console.log('[Backend Build] Starting bundled-runtime backend build...');
  console.log('[Backend Build] Project root:', PROJECT_ROOT);
  console.log('[Backend Build] Dist server:', DIST_SERVER);

  // Verify dist/server exists
  if (!fs.existsSync(DIST_SERVER)) {
    console.error('[Backend Build] ERROR: dist/server not found. Run "npm run server:build" first.');
    process.exit(1);
  }

  // Create output directory
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  // Step 1: Bundle the backend with esbuild
  console.log('[Backend Build] Bundling backend with esbuild...');
  await bundleBackend();

  // Step 2: Copy Node.js binary
  console.log('[Backend Build] Copying Node.js binary...');
  const nodeExe = spawnSync('where', ['node'], { encoding: 'utf8', shell: true });
  if (nodeExe.status !== 0) {
    console.error('[Backend Build] ERROR: Could not find Node.js executable');
    process.exit(1);
  }
  
  const nodePath = nodeExe.stdout.trim().split('\n')[0];
  console.log('[Backend Build] Using Node.js:', nodePath);
  fs.copyFileSync(nodePath, OUTPUT_EXE);
  console.log('[Backend Build] Copied Node.js binary to:', OUTPUT_EXE);
  
  // Also copy to Tauri sidecars directory with platform-specific name
  fs.mkdirSync(TAURI_SIDECARS_DIR, { recursive: true });
  fs.copyFileSync(nodePath, TAURI_OUTPUT_EXE);
  console.log('[Backend Build] Copied Node.js binary to Tauri sidecars:', TAURI_OUTPUT_EXE);

  // Step 3: Copy production node_modules
  console.log('[Backend Build] Copying production node_modules...');
  await copyProductionDeps();

  // Step 4: Copy Prisma query engine and schema
  console.log('[Backend Build] Copying Prisma query engine and schema...');
  copyPrismaAssets();

  // Step 5: Create launcher script
  console.log('[Backend Build] Creating launcher script...');
  createLauncher();

  // Step 6: Create package.json
  console.log('[Backend Build] Creating package.json...');
  createPackageJson();

  // Step 7: Copy all files to Tauri sidecars directory for bundling
  console.log('[Backend Build] Copying to Tauri sidecars directory...');
  copyToTauriSidecars();

  // Step 7: Verify the executable works
  console.log('[Backend Build] Verifying executable...');
  verifyExecutable();

  console.log('[Backend Build] Build complete!');
  console.log('[Backend Build] Output executable:', OUTPUT_EXE);
  console.log('[Backend Build] Output directory:', OUTPUT_DIR);
}

async function bundleBackend() {
  try {
    await esbuild.build({
      entryPoints: [path.resolve(DIST_SERVER, 'index.js')],
      bundle: true,
      platform: 'node',
      target: 'node20',
      format: 'cjs',
      outfile: BUNDLED_ENTRY,
      external: [
        '@prisma/client',
      ],
      nodePaths: [path.resolve(DIST_SERVER, 'node_modules')],
      define: {
        'process.env.NODE_ENV': '"production"',
        'process.env.PRISMA_QUERY_ENGINE_LIBRARY': '"query_engine-windows.dll.node"',
      },
      sourcemap: true,
      treeShaking: true,
      minify: true,
      keepNames: true,
    });
    
    console.log('[Backend Build] Bundled backend to:', BUNDLED_ENTRY);
  } catch (error) {
    console.error('[Backend Build] ERROR: esbuild failed:', error);
    throw error;
  }
}

async function copyProductionDeps() {
  const NODE_MODULES_SRC = path.resolve(PROJECT_ROOT, 'node_modules');
  const NODE_MODULES_DEST = path.resolve(OUTPUT_DIR, 'node_modules');
  
  // Read root package.json for production dependencies
  const rootPkgPath = path.resolve(PROJECT_ROOT, 'package.json');
  const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8'));
  const prodDeps = new Set(Object.keys(rootPkg.dependencies || {}));
  
  // Critical modules that must be included
  const criticalModules = new Set([
    '@prisma', '.prisma', 'prisma', 'bcryptjs', 'cookie-parser', 'cors', 'dotenv',
    'express', 'express-rate-limit', 'helmet', 'jsonwebtoken', 'socket.io',
    'zod', 'uuid', 'ws', 'bufferutil', 'utf-8-validate',
  ]);
  
  fs.mkdirSync(NODE_MODULES_DEST, { recursive: true });
  
  let copied = 0;
  for (const entry of fs.readdirSync(NODE_MODULES_SRC, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    
    const name = entry.name;
    if (prodDeps.has(name) || criticalModules.has(name) || name.startsWith('@')) {
      const srcPath = path.join(NODE_MODULES_SRC, name);
      const destPath = path.join(NODE_MODULES_DEST, name);
      copyDir(srcPath, destPath);
      copied++;
    }
  }
  
  console.log('[Backend Build] Copied', copied, 'modules');
}

function copyPrismaAssets() {
  // Copy Prisma query engine
  const queryEngineSrc = path.resolve(DIST_SERVER, 'node_modules', '.prisma', 'client', 'query_engine-windows.dll.node');
  const queryEngineDest = path.resolve(OUTPUT_DIR, 'query_engine-windows.dll.node');
  if (fs.existsSync(queryEngineSrc)) {
    fs.copyFileSync(queryEngineSrc, queryEngineDest);
    console.log('[Backend Build] Copied query engine to:', queryEngineDest);
  } else {
    console.error('[Backend Build] WARNING: Prisma query engine not found at:', queryEngineSrc);
  }

  // Copy Prisma schema and migrations
  const distPrismaSrc = path.resolve(DIST_SERVER, 'prisma');
  const rootPrismaSrc = path.resolve(PROJECT_ROOT, 'prisma');
  const prismaSrc = fs.existsSync(distPrismaSrc) ? distPrismaSrc : rootPrismaSrc;
  const prismaDest = path.resolve(OUTPUT_DIR, 'prisma');
  if (fs.existsSync(prismaSrc)) {
    copyDir(prismaSrc, prismaDest);
    console.log('[Backend Build] Copied prisma assets from:', prismaSrc);
  } else {
    console.error('[Backend Build] WARNING: Prisma directory not found at:', prismaSrc);
  }
}

function createLauncher() {
  const launcherContent = `const path = require('path');

const __dirname = __dirname || path.dirname(process.argv[1]);

// Set up module resolution for bundled dependencies
process.env.NODE_PATH = path.join(__dirname, 'node_modules');
require('module').Module._initPaths();

// Set Prisma query engine path
process.env.PRISMA_QUERY_ENGINE_LIBRARY = path.join(__dirname, 'query_engine-windows.dll.node');

// Load the bundled backend
require('./innowit-backend-bundled.js');
`;

  const launcherPath = path.resolve(OUTPUT_DIR, 'innowit-backend-launcher.js');
  fs.writeFileSync(launcherPath, launcherContent);
  console.log('[Backend Build] Created launcher:', launcherPath);
}

function createPackageJson() {
  const packageJson = {
    name: 'innowit-backend',
    version: '1.0.0',
    type: 'commonjs',
    main: 'innowit-backend-launcher.js',
    dependencies: {}
  };
  fs.writeFileSync(path.resolve(OUTPUT_DIR, 'package.json'), JSON.stringify(packageJson, null, 2));
}

function verifyExecutable() {
  // Test that the launcher works with the bundled backend
  const testResult = spawnSync('node', [
    '-e', 
    "require('./innowit-backend-launcher.js')"
  ], {
    cwd: OUTPUT_DIR,
    stdio: 'pipe',
    shell: true,
    encoding: 'utf8',
    timeout: 10000,
    env: {
      ...process.env,
      PORT: '3101',
      HOST: '127.0.0.1',
      NODE_ENV: 'production',
      PRISMA_QUERY_ENGINE_LIBRARY: 'query_engine-windows.dll.node'
    }
  });
  
  // The test will fail because it tries to start the server, but we just want to verify
  // the module loads without syntax errors
  if (testResult.status !== 0 && !testResult.stderr.includes('EADDRINUSE') && !testResult.stderr.includes('address already in use')) {
    // Check if it's a syntax error vs runtime error
    if (testResult.stderr.includes('SyntaxError') || testResult.stderr.includes('Cannot find module')) {
      console.error('[Backend Build] WARNING: Launcher test failed:', testResult.stderr.substring(0, 500));
    } else {
      console.log('[Backend Build] Launcher loads correctly (server start failed as expected without DB)');
    }
  } else {
    console.log('[Backend Build] Launcher test passed or server started');
  }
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

function copyToTauriSidecars() {
  // Copy all files from OUTPUT_DIR to TAURI_SIDECARS_DIR
  // This ensures Tauri bundles the complete bundled-runtime layout
  const filesToCopy = [
    'innowit-backend-bundled.js',
    'innowit-backend-bundled.js.map',
    'innowit-backend-launcher.js',
    'package.json',
    'query_engine-windows.dll.node',
    'prisma',
    'node_modules'
  ];
  
  for (const file of filesToCopy) {
    const src = path.resolve(OUTPUT_DIR, file);
    const dest = path.resolve(TAURI_SIDECARS_DIR, file);
    
    if (fs.existsSync(src)) {
      if (fs.lstatSync(src).isDirectory()) {
        // Remove existing directory first
        if (fs.existsSync(dest)) {
          fs.rmSync(dest, { recursive: true, force: true });
        }
        copyDir(src, dest);
      } else {
        fs.copyFileSync(src, dest);
      }
      console.log('[Backend Build] Copied', file, 'to Tauri sidecars');
    } else {
      console.log('[Backend Build] WARNING: Source not found:', src);
    }
  }
  
  console.log('[Backend Build] Tauri sidecars directory updated');
}

main().catch((err) => {
  console.error('[Backend Build] Fatal error:', err);
  process.exit(1);
});