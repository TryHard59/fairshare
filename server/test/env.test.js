import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env.js';

const validSource = {
  NODE_ENV: 'production',
  PORT: '8080',
  MONGODB_URI: 'mongodb+srv://cluster.example.net/fairshare',
  JWT_SECRET: 'a'.repeat(32),
  CLIENT_ORIGIN: 'https://fairshare.example.com',
};

describe('loadEnv', () => {
  it('returns typed, frozen configuration for a valid environment', () => {
    const config = loadEnv(validSource);

    expect(config).toEqual({ ...validSource, PORT: 8080 });
    expect(Object.isFrozen(config)).toBe(true);
  });

  it.each([
    ['a missing JWT_SECRET', { JWT_SECRET: undefined }, /JWT_SECRET is required/],
    [
      'the placeholder JWT_SECRET',
      { JWT_SECRET: 'replace-me' },
      /JWT_SECRET is still the placeholder/,
    ],
    ['a short JWT_SECRET', { JWT_SECRET: 'short-secret' }, /JWT_SECRET must be at least 32/],
    ['a missing MONGODB_URI', { MONGODB_URI: undefined }, /MONGODB_URI is required/],
    [
      'a non-MongoDB URI',
      { MONGODB_URI: 'postgres://localhost/db' },
      /MONGODB_URI must be a mongodb/,
    ],
    [
      'an origin with a path',
      { CLIENT_ORIGIN: 'http://localhost:5173/' },
      /CLIENT_ORIGIN must be a bare/,
    ],
    ['a port that is not a number', { PORT: 'eighty' }, /PORT must be a port number/],
    [
      'an unknown NODE_ENV',
      { NODE_ENV: 'staging' },
      /NODE_ENV must be development, test or production/,
    ],
  ])('refuses to start with %s', (_, override, message) => {
    expect(() => loadEnv({ ...validSource, ...override })).toThrow(message);
  });
});
