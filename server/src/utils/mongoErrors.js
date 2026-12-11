import { AppError } from './AppError.js';

const DUPLICATE_KEY_ERROR_CODE = 11000;

export function isDuplicateKeyError(error) {
  return error.code === DUPLICATE_KEY_ERROR_CODE;
}

/**
 * For a promise's .catch: turns a unique-index violation into a 409 whose message says what
 * was duplicated, and rethrows anything else untouched.
 */
export function conflictOnDuplicateKey(message) {
  return (error) => {
    throw isDuplicateKeyError(error) ? AppError.conflict(message) : error;
  };
}
