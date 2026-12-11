import { computeShares } from '@fairshare/shared/splits';
import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { errorHandler, notFound } from '../src/middleware/errorHandler.js';
import { requestLogger } from '../src/middleware/requestLogger.js';
import { AppError } from '../src/utils/AppError.js';

const Probe = mongoose.model(
  'ErrorHandlerProbe',
  new mongoose.Schema({ name: { type: String, required: [true, 'Name is required.'] } }),
);

// Handlers are plain async functions: Express 5 forwards their rejections to the error
// handler without any wrapper, which every case below relies on.
function appThatFails(failure) {
  const app = express();
  app.use(requestLogger);
  app.use(express.json({ limit: '100kb' }));
  app.post('/fail', async () => {
    await failure();
  });
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

async function failureResponse(failure) {
  const response = await request(appThatFails(failure)).post('/fail');
  expect(response.body.error.requestId).toBe(response.headers['x-request-id']);
  return response;
}

describe('errorHandler', () => {
  it('maps a zod failure to 400 VALIDATION_FAILED with field details', async () => {
    const response = await failureResponse(() =>
      z.object({ name: z.string().min(2, 'Too short.') }).parse({ name: 'a' }),
    );

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'VALIDATION_FAILED',
      message: 'Too short.',
      details: [{ path: 'name', message: 'Too short.' }],
    });
  });

  it('maps a split that does not add up to 400 VALIDATION_FAILED at the splits path', async () => {
    const response = await failureResponse(() =>
      computeShares({
        amountPaise: 100,
        splitType: 'EXACT',
        participants: [{ user: 'a'.repeat(24), sharePaise: 99 }],
      }),
    );

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_FAILED');
    expect(response.body.error.details).toEqual([
      { path: 'splits', message: expect.stringMatching(/^Splits must sum to the total/) },
    ]);
  });

  it('maps a mongoose ValidationError to 400 VALIDATION_FAILED', async () => {
    const response = await failureResponse(() => new Probe({}).validate());

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: [{ path: 'name', message: 'Name is required.' }],
    });
  });

  it('maps a mongoose CastError to 400 INVALID_ID', async () => {
    const response = await failureResponse(() => {
      throw new mongoose.Error.CastError('ObjectId', 'abc', '_id');
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_ID');
  });

  it('maps a duplicate key error to 409 CONFLICT without the driver message', async () => {
    const response = await failureResponse(() => {
      throw Object.assign(new Error('E11000 duplicate key error index: email_1'), { code: 11000 });
    });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: 'CONFLICT',
      message: 'That record already exists.',
    });
    expect(JSON.stringify(response.body)).not.toContain('E11000');
  });

  it.each([
    [AppError.unauthenticated(), 401, 'UNAUTHENTICATED'],
    [AppError.forbidden(), 403, 'FORBIDDEN'],
    [AppError.notFound('No such group.'), 404, 'NOT_FOUND'],
    [AppError.conflict('Already recorded.'), 409, 'CONFLICT'],
    [AppError.tooManyRequests('Slow down.'), 429, 'TOO_MANY_REQUESTS'],
  ])('passes an AppError through as %#', async (appError, status, code) => {
    const response = await failureResponse(() => {
      throw appError;
    });

    expect(response.status).toBe(status);
    expect(response.body.error).toMatchObject({ code, message: appError.message });
  });

  it('answers anything unrecognised with a generic 500 that leaks nothing', async () => {
    const response = await failureResponse(() => {
      throw new Error('connection pool exhausted at 10.0.0.5');
    });

    expect(response.status).toBe(500);
    expect(response.body.error).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong on our side. Please try again.',
      requestId: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
  });

  it('rejects a body that is not valid JSON', async () => {
    const response = await request(appThatFails(() => {}))
      .post('/fail')
      .set('Content-Type', 'application/json')
      .send('{"name":');

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'VALIDATION_FAILED',
      message: 'The request body is not valid JSON.',
    });
  });

  it('rejects a body over 100kb', async () => {
    const response = await request(appThatFails(() => {}))
      .post('/fail')
      .send({ note: 'x'.repeat(101 * 1024) });

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('answers an unknown route with 404 NOT_FOUND', async () => {
    const response = await request(appThatFails(() => {})).get('/nowhere');

    expect(response.status).toBe(404);
    expect(response.body.error).toMatchObject({
      code: 'NOT_FOUND',
      message: 'No route matches GET /nowhere.',
    });
  });
});
