import { OBJECT_ID_PATTERN } from '@fairshare/shared/schemas';
import { z } from 'zod';
import { AppError } from '../utils/AppError.js';

const objectIdSchema = z.string().regex(OBJECT_ID_PATTERN);

export const groupParamsSchema = z.object({ groupId: objectIdSchema });

export const expenseParamsSchema = z.object({ expenseId: objectIdSchema });

export const memberParamsSchema = z.object({ userId: objectIdSchema });

/**
 * Parses ids taken from the URL. A malformed id names something that cannot exist, so it is
 * reported as 400 INVALID_ID rather than as a body validation failure.
 */
export function parseIdParams(schema, params) {
  const result = schema.safeParse(params);
  if (!result.success) {
    const [{ path }] = result.error.issues;
    throw AppError.invalidId(`The ${path.join('.')} in the URL is not a valid id.`);
  }
  return result.data;
}
