import { SplitError } from '@fairshare/shared/splits';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';
import { isDuplicateKeyError } from '../utils/mongoErrors.js';

export function notFound(req, res, next) {
  next(AppError.notFound(`No route matches ${req.method} ${req.originalUrl}.`));
}

/**
 * The only place an error becomes a response. Known failures are translated into the API's
 * error codes; anything unrecognised is logged against the request id and answered with a
 * generic 500, so stack traces and driver messages never reach the client.
 */
export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }
  const appError = toAppError(error);
  if (appError.status >= 500) {
    req.log.error({ err: error }, 'Unhandled error');
  }
  res.status(appError.status).json({ error: toErrorBody(appError, req.id) });
}

function toAppError(error) {
  if (error instanceof AppError) {
    return error;
  }
  if (error instanceof ZodError || error instanceof SplitError) {
    const details = error.issues.map(({ path, message }) => ({ path: path.join('.'), message }));
    return AppError.validation(details[0].message, details);
  }
  if (error instanceof mongoose.Error.ValidationError) {
    const details = Object.values(error.errors).map(({ path, message }) => ({ path, message }));
    return AppError.validation(details[0].message, details);
  }
  if (error instanceof mongoose.Error.CastError) {
    return AppError.invalidId('That id is not valid.');
  }
  if (error instanceof jwt.JsonWebTokenError) {
    return AppError.unauthenticated('Your session is invalid or has expired. Sign in again.');
  }
  if (isDuplicateKeyError(error)) {
    return AppError.conflict('That record already exists.');
  }
  if (error.type === 'entity.parse.failed') {
    return AppError.validation('The request body is not valid JSON.');
  }
  if (error.type === 'entity.too.large') {
    return AppError.payloadTooLarge('The request body is too large.');
  }
  return AppError.internal();
}

function toErrorBody(appError, requestId) {
  const body = { code: appError.code, message: appError.message };
  if (appError.details !== undefined) {
    body.details = appError.details;
  }
  body.requestId = requestId;
  return body;
}
