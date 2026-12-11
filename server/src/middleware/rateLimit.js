import { MINUTE, rateLimit } from 'express-rate-limit';
import { AppError } from '../utils/AppError.js';

/**
 * Slows down password guessing on the credential endpoints: ten failed attempts per client
 * address in fifteen minutes. Successful requests are not counted, so the limit only affects
 * someone who keeps getting it wrong. A new limiter, with its own counters, is made per app.
 */
export function createCredentialRateLimit() {
  return rateLimit({
    windowMs: 15 * MINUTE,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler(req, res, next) {
      next(AppError.tooManyRequests('Too many attempts. Wait a few minutes and try again.'));
    },
  });
}
