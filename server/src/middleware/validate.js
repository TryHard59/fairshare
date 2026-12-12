import { parseIdParams } from '../validators/params.js';

/**
 * Parses the request parts named in `schemas` (body, query) and exposes the results as
 * req.valid, so controllers only ever read validated, normalised input. A failure is a
 * ZodError, which the error handler answers with 400 VALIDATION_FAILED and per-field details.
 */
export function validate(schemas) {
  return (req, res, next) => {
    req.valid ??= {};
    for (const [part, schema] of Object.entries(schemas)) {
      req.valid[part] = schema.parse(req[part] ?? {});
    }
    next();
  };
}

/**
 * Parses the ids in the URL into req.valid.params. It runs before body validation, so a
 * request for something that cannot exist is answered 400 INVALID_ID whatever its body says.
 */
export function validateIds(schema) {
  return (req, res, next) => {
    req.valid ??= {};
    req.valid.params = parseIdParams(schema, req.params);
    next();
  };
}
