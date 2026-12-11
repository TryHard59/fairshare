import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{shared,server}/test/**/*.test.js'],
    environment: 'node',
    // bcrypt at cost 12 takes about half a second per hash, and integration tests sign up
    // several people, so the default five-second budget is too tight.
    testTimeout: 20_000,
    globalSetup: ['server/test/support/globalSetup.js'],
    setupFiles: ['server/test/support/setupEnvironment.js'],
    env: {
      NODE_ENV: 'test',
      PORT: '4000',
      JWT_SECRET: 'test-only-secret-long-enough-to-pass-validation',
      CLIENT_ORIGIN: 'http://localhost:5173',
    },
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
