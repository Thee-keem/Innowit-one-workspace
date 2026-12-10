#!/usr/bin/env node
/**
 * Build script for Node.js Single Executable Application (SEA)
 * Following the official Node.js SEA documentation
 * https://nodejs.org/docs/latest/api/single_executable_applications.html
 * 
 * Uses postject for blob injection with auto-detected sentinel
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DIST_SERVER = path.resolve(PROJECT_ROOT, 'dist', 'server');
const SEA_CONFIG = path.resolve(PROJECT_ROOT, 'sea-config.json');
const OUTPUT_DIR = path.resolve(PROJECT_ROOT, 'dist', 'sidecars');
const OUTPUT_EXE = path.resolve(OUTPUT_DIR, 'innowit-backend.exe');
const BLOB_PATH = path.resolve(OUTPUT_DIR, 'sea-blob.blob');
const POSTJECT = path.resolve(PROJECT_ROOT, 'node_modules', '.bin', 'postject');

async function main() {
  console.log('[SEA Build] Starting Single Executable Application build...');
  console.log('[SEA Build] Project root:', PROJECT_ROOT);
  console.log('[SEA Build] Dist server:', DIST_SERVER);

  // Verify dist/server exists
  if (!fs.existsSync(DIST_SERVER)) {
    console.error('[SEA Build] ERROR: dist/server not found. Run "npm run server:build" first.');
    process.exit(1);
  }

  // Create output directory
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  // Step 1: Bundle the backend with esbuild first (to handle ES modules, etc.)
  console.log('[SEA Build] Bundling backend with esbuild...');
  await bundleBackend();

  // Step 2: Create sea-config.json
  console.log('[SEA Build] Creating sea-config.json...');
  const seaConfig = {
    main: path.resolve(OUTPUT_DIR, 'innowit-backend-bundled.js'),
    output: BLOB_PATH,
    disableExperimentalSEAWarning: true,
    // Resources that can be read via fs
    resources: {
      'dist/server/**/*': DIST_SERVER,
    },
    // Include Prisma query engine as resource
    assets: {
      'query_engine-windows.dll.node': path.resolve(DIST_SERVER, 'node_modules', '.prisma', 'client', 'query_engine-windows.dll.node'),
    }
  };

  fs.writeFileSync(SEA_CONFIG, JSON.stringify(seaConfig, null, 2));
  console.log('[SEA Build] SEA config written to:', SEA_CONFIG);

  // Step 3: Generate the SEA blob
  console.log('[SEA Build] Generating SEA blob...');
  const blobResult = spawnSync('node', [
    '--experimental-sea-config',
    SEA_CONFIG
  ], {
    cwd: PROJECT_ROOT,
    stdio: 'inherit',
    shell: true
  });

  if (blobResult.status !== 0) {
    console.error('[SEA Build] ERROR: Failed to generate SEA blob');
    process.exit(1);
  }

  console.log('[SEA Build] SEA blob generated successfully:', BLOB_PATH);

  // Step 4: Copy Node.js binary to output (to a path without spaces first)
  console.log('[SEA Build] Copying Node.js binary...');
  
  // Find Node.js executable
  const nodeExe = spawnSync('where', ['node'], { encoding: 'utf8', shell: true });
  if (nodeExe.status !== 0) {
    console.error('[SEA Build] ERROR: Could not find Node.js executable');
    process.exit(1);
  }
  
  const nodePath = nodeExe.stdout.trim().split('\n')[0];
  console.log('[SEA Build] Using Node.js:', nodePath);

  // Copy Node.js binary to a temp location without spaces, then to output
  const tempNodeExe = path.resolve(OUTPUT_DIR, 'node-temp.exe');
  fs.copyFileSync(nodePath, tempNodeExe);
  fs.copyFileSync(tempNodeExe, OUTPUT_EXE);
  console.log('[SEA Build] Copied Node.js binary to:', OUTPUT_EXE);

  // Step 5: Inject the blob using postject with auto-detected sentinel
  console.log('[SEA Build] Injecting blob into binary using postject (auto-sentinel)...');
  
  // Let postject auto-detect the sentinel (don't specify --sentinel-fuse)
  const injectResult = spawnSync(POSTJECT, [
    OUTPUT_EXE,
    'NODE_SEA_BLOB',
    BLOB_PATH
  ], {
    cwd: PROJECT_ROOT,
    stdio: 'inherit',
    shell: true
  });

  if (injectResult.status !== 0) {
    console.error('[SEA Build] ERROR: postject injection failed');
    console.error('[SEA Build] Trying node --build-sea with temp node...');
    
    // Fallback: Node.js 20.6+ supports --build-sea, use temp node without spaces
    const fallbackResult = spawnSync(tempNodeExe, [
      '--build-sea',
      SEA_CONFIG,
      OUTPUT_EXE
    ], {
      cwd: PROJECT_ROOT,
      stdio: 'inherit',
      shell: true,
      windowsVerbatimArguments: true
    });
    
    if (fallbackResult.status !== 0) {
      console.error('[SEA Build] ERROR: Both postject and node --build-sea failed');
      process.exit(1);
    } else {
      console.log('[SEA Build] node --build-sea injection successful!');
    }
  } else {
    console.log('[SEA Build] Postject injection successful (auto-sentinel)!');
  }

  // Clean up temp file
  try { fs.unlinkSync(tempNodeExe); } catch {}

  // Step 6: Verify the executable works
  console.log('[SEA Build] Verifying executable...');
  const testResult = spawnSync(OUTPUT_EXE, ['-e', 'console.log("SEA test OK")'], {
    cwd: OUTPUT_DIR,
    stdio: 'pipe',
    shell: true,
    encoding: 'utf8',
    timeout: 10000,
    env: {
      ...process.env,
      PRISMA_QUERY_ENGINE_LIBRARY: 'query_engine-windows.dll.node'
    }
  });
  
  if (testResult.status === 0) {
    console.log('[SEA Build] SEA test execution successful:', testResult.stdout.trim());
  } else {
    console.log('[SEA Build] SEA test failed (may need full config):', testResult.stderr);
    console.log('[SEA Build] Continuing anyway - will verify with full backend test later');
  }

  // Step 7: Copy Prisma query engine to output directory for runtime access
  console.log('[SEA Build] Copying Prisma query engine...');
  const queryEngineSrc = path.resolve(DIST_SERVER, 'node_modules', '.prisma', 'client', 'query_engine-windows.dll.node');
  const queryEngineDest = path.resolve(OUTPUT_DIR, 'query_engine-windows.dll.node');
  if (fs.existsSync(queryEngineSrc)) {
    fs.copyFileSync(queryEngineSrc, queryEngineDest);
    console.log('[SEA Build] Copied query engine to:', queryEngineDest);
  } else {
    console.error('[SEA Build] WARNING: Prisma query engine not found at:', queryEngineSrc);
  }

  // Copy Prisma schema
  const prismaSrc = path.resolve(DIST_SERVER, 'prisma');
  const prismaDest = path.resolve(OUTPUT_DIR, 'prisma');
  if (fs.existsSync(prismaSrc)) {
    copyDir(prismaSrc, prismaDest);
  }

  // Create a minimal package.json for the sidecar
  const packageJson = {
    name: 'innowit-backend',
    version: '1.0.0',
    type: 'commonjs',
    main: 'innowit-backend.exe',
    dependencies: {}
  };
  fs.writeFileSync(path.resolve(OUTPUT_DIR, 'package.json'), JSON.stringify(packageJson, null, 2));

  console.log('[SEA Build] Build complete!');
  console.log('[SEA Build] Output executable:', OUTPUT_EXE);
  console.log('[SEA Build] Output directory:', OUTPUT_DIR);
}

async function bundleBackend() {
  const OUTPUT_DIR = path.resolve(PROJECT_ROOT, 'dist', 'sidecars');
  const BUNDLED_ENTRY = path.resolve(OUTPUT_DIR, 'innowit-backend-bundled.js');
  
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
      // Ensure Prisma query engine is accessible
      plugins: [{
        name: 'prisma-query-engine',
        setup(build) {
          build.onResolve({ filter: /^query_engine-windows\.dll\.node$/ }, () => ({
            path: path.resolve(DIST_SERVER, 'node_modules', '.prisma', 'client', 'query_engine-windows.dll.node'),
            external: true,
          }));
        }
      }]
    });
    
    console.log('[SEA Build] Bundled backend to:', BUNDLED_ENTRY);
  } catch (error) {
    console.error('[SEA Build] ERROR: esbuild failed:', error);
    throw error;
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

main().catch((err) => {
  console.error('[SEA Build] Fatal error:', err);
  process.exit(1);
});