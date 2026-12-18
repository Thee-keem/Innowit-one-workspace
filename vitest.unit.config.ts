import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    include: [
      'src/tests/crm/**/*.test.ts',
      'src/tests/automation/**/*.test.ts',
      'src/tests/reporting/**/*.test.ts',
    ],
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
