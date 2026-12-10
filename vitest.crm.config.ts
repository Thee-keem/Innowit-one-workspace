import { defineConfig } from 'vitest/config';
import path from 'path';

/**
 * Isolated config for the DEF-010 CRM task-toggle tests.
 *
 * DB-free: the API client is mocked, so this does not reuse the root
 * `vitest.config.ts` setup that opens a PostgreSQL connection.
 */
export default defineConfig({
  test: {
    include: ['src/tests/crm/**/*.test.ts'],
    environment: 'node',
    fileParallelism: false,
    sequence: { shuffle: false, concurrent: false },
    testTimeout: 30000,
    hookTimeout: 30000,
  },
  resolve: {
    alias: {
      '@': path.resolve(process.cwd(), 'src'),
    },
  },
});
