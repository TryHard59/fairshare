import { findSessionUser } from '../services/authService.js';
import { AppError } from '../utils/AppError.js';
import { readSessionToken } from '../utils/sessionCookie.js';

/** Admits a request only with a valid session cookie, and attaches its user as req.user. */
export async function requireAuth(req, res, next) {
  const token = readSessionToken(req);
  if (token === undefined) {
    throw AppError.unauthenticated();
  }
  req.user = await findSessionUser(token);
  next();
}
