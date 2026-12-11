import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{shared,server}/test/**/*.test.js'],
    environment: 'node',
    env: {
      NODE_ENV: 'test',
      PORT: '4000',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/fairshare-test',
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
