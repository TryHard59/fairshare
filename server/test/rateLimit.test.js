import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { createCredentialRateLimit } from '../src/middleware/rateLimit.js';
import { requestLogger } from '../src/middleware/requestLogger.js';

function appWithLimitedSignIn() {
  const app = express();
  app.use(requestLogger);
  app.post('/sign-in/:outcome', createCredentialRateLimit(), (req, res) => {
    res.status(req.params.outcome === 'succeeds' ? 200 : 401).end();
  });
  app.use(errorHandler);
  return app;
}

describe('createCredentialRateLimit', () => {
  it('allows ten failed attempts and refuses the eleventh with 429', async () => {
    const app = appWithLimitedSignIn();
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      expect((await request(app).post('/sign-in/fails')).status).toBe(401);
    }

    const response = await request(app).post('/sign-in/fails');

    expect(response.status).toBe(429);
    expect(response.body.error).toMatchObject({
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many attempts. Wait a few minutes and try again.',
    });
  });

  it('does not count successful attempts', async () => {
    const app = appWithLimitedSignIn();
    for (let attempt = 1; attempt <= 15; attempt += 1) {
      expect((await request(app).post('/sign-in/succeeds')).status).toBe(200);
    }

    expect((await request(app).post('/sign-in/fails')).status).toBe(401);
  });
});
