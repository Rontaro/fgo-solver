/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

// npm run laplace: the Laplace corpus comparison (src/laplace/corpus.laplace.ts),
// kept out of npm test (it needs public/data and the fetched corpus, and runs long).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.laplace.ts'],
    testTimeout: 6 * 60 * 60 * 1000,
  },
});
