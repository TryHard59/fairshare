/**
 * Parses the request parts named in `schemas` (body, query) and exposes the results as
 * req.valid, so controllers only ever read validated, normalised input. A failure is a
 * ZodError, which the error handler answers with 400 VALIDATION_FAILED and per-field details.
 */
export function validate(schemas) {
  return (req, res, next) => {
    req.valid = {};
    for (const [part, schema] of Object.entries(schemas)) {
      req.valid[part] = schema.parse(req[part] ?? {});
    }
    next();
  };
}
