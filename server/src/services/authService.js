import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { conflictOnDuplicateKey } from '../utils/mongoErrors.js';
import { SESSION_LIFETIME_SECONDS } from '../utils/sessionCookie.js';

const BCRYPT_COST = 12;
const TOKEN_ALGORITHM = 'HS256';

// A bcrypt hash of a throwaway string. Login compares against it when no account has the
// email, so an unknown email costs the same hashing time as a wrong password and response
// times do not reveal which emails are registered.
const UNKNOWN_ACCOUNT_HASH = '$2b$12$/0VlSLW/LNRstZp2zItwd.ZeTXLJedLUODQDVfoI.2UQlnBtPvpOS';

export async function registerUser({ name, email, password }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  return User.create({ name, email, passwordHash }).catch(
    conflictOnDuplicateKey('An account with this email already exists.'),
  );
}

export async function authenticate({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordMatches = await bcrypt.compare(
    password,
    user?.passwordHash ?? UNKNOWN_ACCOUNT_HASH,
  );
  if (user === null || !passwordMatches) {
    throw AppError.unauthenticated('Email or password is incorrect.');
  }
  return user;
}

export function issueSessionToken(user) {
  return jwt.sign({}, env.JWT_SECRET, {
    subject: user.id,
    expiresIn: SESSION_LIFETIME_SECONDS,
    algorithm: TOKEN_ALGORITHM,
  });
}

/**
 * Resolves a session token to its user. A malformed, tampered or expired token makes
 * jwt.verify throw a JsonWebTokenError, which the error handler answers with 401; a valid
 * token for an account that no longer exists is refused the same way.
 */
export async function findSessionUser(token) {
  const { sub: userId } = jwt.verify(token, env.JWT_SECRET, { algorithms: [TOKEN_ALGORITHM] });
  const user = await User.findById(userId);
  if (user === null) {
    throw AppError.unauthenticated();
  }
  return user;
}
