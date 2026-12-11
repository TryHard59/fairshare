import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{shared,server}/test/**/*.test.js'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['shared/src/**/*.js', 'server/src/services/**/*.js'],
      reporter: ['text'],
      thresholds: {
        statements: 80,
      },
    },
  },
});
