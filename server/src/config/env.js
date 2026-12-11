import { z } from 'zod';

// The value shipped in .env.example. Signing sessions with it would mean signing them with a
// secret that is published in the repository.
const PLACEHOLDER_JWT_SECRET = 'replace-me';

const envSchema = z.object({
  NODE_ENV: z.enum(
    ['development', 'test', 'production'],
    'must be development, test or production',
  ),
  PORT: z.coerce
    .number('must be a port number')
    .int('must be a port number')
    .min(1, 'must be a port number')
    .max(65535, 'must be a port number'),
  MONGODB_URI: z
    .string('is required')
    .regex(/^mongodb(\+srv)?:\/\//, 'must be a mongodb:// or mongodb+srv:// connection string'),
  JWT_SECRET: z
    .string('is required')
    .refine(
      (secret) => secret !== PLACEHOLDER_JWT_SECRET,
      'is still the placeholder from .env.example',
    )
    .refine((secret) => secret.length >= 32, 'must be at least 32 characters long'),
  CLIENT_ORIGIN: z
    .url({ protocol: /^https?$/, error: 'must be an http or https URL' })
    .refine(
      (url) => new URL(url).origin === url,
      'must be a bare origin such as http://localhost:5173, with no path or trailing slash',
    ),
});

/**
 * Validates the process environment once, at import, so that a misconfigured server stops
 * before it opens a port instead of failing on the first request that needs the bad value.
 */
export function loadEnv(source) {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `  ${issue.path.join('.')} ${issue.message}`,
    );
    throw new Error(
      `Invalid environment configuration:\n${problems.join('\n')}\nSee .env.example for the expected values.`,
    );
  }
  return Object.freeze(result.data);
}

export const env = loadEnv(process.env);
