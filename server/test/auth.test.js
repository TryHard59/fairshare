import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { useTestDatabase } from './support/database.js';

useTestDatabase();

const asha = { name: 'Asha Rao', email: 'asha@example.com', password: 'correct horse battery' };

let app;

beforeEach(() => {
  app = createApp();
});

function sessionCookieOf(response) {
  return response.headers['set-cookie']?.find((cookie) => cookie.startsWith('fairshare_session='));
}

function unsignedToken(userId) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const expiresAt = Math.floor(Date.now() / 1000) + 60;
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode({ sub: userId, exp: expiresAt })}.`;
}

describe('POST /api/auth/register', () => {
  it('creates the account, starts a session and never returns the password hash', async () => {
    const response = await request(app).post('/api/auth/register').send(asha);

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{24}$/),
      name: 'Asha Rao',
      email: 'asha@example.com',
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });

    const cookie = sessionCookieOf(response);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Max-Age=604800');
    expect(cookie).toContain('Path=/');

    const stored = await User.findById(response.body.data.id).select('+passwordHash');
    expect(stored.passwordHash).toMatch(/^\$2b\$12\$/);
  });

  it('refuses a second account for the same email', async () => {
    await request(app).post('/api/auth/register').send(asha);

    const response = await request(app)
      .post('/api/auth/register')
      .send({ ...asha, email: 'ASHA@example.com' });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: 'CONFLICT',
      message: 'An account with this email already exists.',
    });
  });

  it('reports every invalid field', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: 'short' });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      { path: 'name', message: 'Use at least 2 characters.' },
      { path: 'email', message: 'Enter a valid email address.' },
      { path: 'password', message: 'Use at least 8 characters.' },
    ]);
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await request(app).post('/api/auth/register').send(asha);
  });

  it('starts a session that /me accepts, without returning the hash', async () => {
    const agent = request.agent(app);

    const login = await agent
      .post('/api/auth/login')
      .send({ email: 'ASHA@example.com', password: asha.password });

    expect(login.status).toBe(200);
    expect(sessionCookieOf(login)).toBeDefined();
    expect(JSON.stringify(login.body)).not.toMatch(/passwordHash|\$2b\$/);

    const me = await agent.get('/api/auth/me');

    expect(me.status).toBe(200);
    expect(me.body.data).toEqual(login.body.data);
  });

  it('answers a wrong password and an unknown email identically', async () => {
    const attempts = [
      { email: asha.email, password: 'incorrect horse' },
      { email: 'nobody@example.com', password: asha.password },
    ];

    for (const attempt of attempts) {
      const response = await request(app).post('/api/auth/login').send(attempt);

      expect(response.status).toBe(401);
      expect(response.body.error).toMatchObject({
        code: 'UNAUTHENTICATED',
        message: 'Email or password is incorrect.',
      });
      expect(sessionCookieOf(response)).toBeUndefined();
    }
  });

  it('refuses even the right password after ten failed attempts', async () => {
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const response = await request(app)
        .post('/api/auth/login')
        .send({ email: asha.email, password: 'incorrect horse' });
      expect(response.status).toBe(401);
    }

    const response = await request(app).post('/api/auth/login').send(asha);

    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});

describe('GET /api/auth/me', () => {
  it('requires a session', async () => {
    const response = await request(app).get('/api/auth/me');

    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({
      code: 'UNAUTHENTICATED',
      message: 'Sign in to continue.',
    });
  });

  it.each([
    [
      'signed with another secret',
      (userId) => jwt.sign({}, 'another-secret-of-sufficient-length', { subject: userId }),
    ],
    [
      'that has expired',
      (userId) => jwt.sign({}, env.JWT_SECRET, { subject: userId, expiresIn: -60 }),
    ],
    ['with no signature at all', (userId) => unsignedToken(userId)],
    ['that is not a token', () => 'not-a-token'],
    [
      'for an account that no longer exists',
      () => jwt.sign({}, env.JWT_SECRET, { subject: new Types.ObjectId().toString() }),
    ],
  ])('refuses a token %s', async (_, makeToken) => {
    const registered = await request(app).post('/api/auth/register').send(asha);

    const response = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `fairshare_session=${makeToken(registered.body.data.id)}`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('POST /api/auth/logout', () => {
  it('clears the session so the next request is unauthenticated', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(asha);
    expect((await agent.get('/api/auth/me')).status).toBe(200);

    const logout = await agent.post('/api/auth/logout');

    expect(logout.status).toBe(204);
    expect(sessionCookieOf(logout)).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });
});
